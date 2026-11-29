#!/usr/bin/env python3
"""Build Moxie's fine-tuning dataset.

Replaces generate_moxie_dataset.py, which repeated one hard-coded snippet per
category (145 distinct prompts across 5,100 rows).

Pipeline (each stage is resumable; rerun the same command after a crash or a
rate-limit and it continues where it stopped):

  1. tasks    For every topic, ask a teacher LLM for N concrete, self-contained
              user requests of mixed kinds (implement, debug, review, explain,
              design, research). Saved to data/raw/tasks.jsonl
  2. answers  Ask the teacher to answer each task as Moxie. Saved to
              data/raw/answers.jsonl
  3. build    Quality-check answers (length, code fences, Python/JS syntax,
              refusals, wrong identity), dedupe, add hand-written identity rows,
              write moxie_train.jsonl + moxie_manifest.json

Usage:
  python3 build_moxie_dataset.py all                 # everything
  python3 build_moxie_dataset.py tasks --per-topic 16
  python3 build_moxie_dataset.py answers --workers 4
  python3 build_moxie_dataset.py build
  python3 build_moxie_dataset.py answers --limit 20  # quick trial

Teacher models come from .env. Only providers whose output may be used to
train another model are used: Groq gpt-oss-120b (Apache-2.0 weights),
NVIDIA Nemotron (NVIDIA open model license), OpenRouter GLM (MIT weights).
Gemini and Claude are deliberately NOT used as teachers: their terms forbid
using outputs to train competing models.
"""

import argparse
import hashlib
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import threading
import time
import ast
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

from moxie_creator import creator_rows
from moxie_identity import SYSTEM_PROMPT, identity_rows

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
TASKS_FILE = RAW / "tasks.jsonl"
ANSWERS_FILE = RAW / "answers.jsonl"
REJECTS_FILE = RAW / "rejects.jsonl"
OUT_FILE = ROOT / "moxie_train.jsonl"
MANIFEST_FILE = ROOT / "moxie_manifest.json"

# ---------------------------------------------------------------------------
# Topics. Each category lists concrete topics and the language(s) that fit.
# ---------------------------------------------------------------------------
CATEGORIES = {
    "JavaScript": (
        "javascript",
        [
            "async/await vs promise chains",
            "array reduce/map/filter pipelines",
            "destructuring and spread pitfalls",
            "fetch with timeouts, retries and AbortController",
            "the event loop, microtasks and macrotasks",
            "closures and scope bugs in loops",
            "ESM vs CommonJS interop",
            "debounce and throttle",
            "Date and timezone handling",
            "deep clone vs structuredClone",
            "regular expressions for validation",
            "error handling and custom Error classes",
        ],
    ),
    "TypeScript": (
        "typescript",
        [
            "generics with constraints",
            "discriminated unions and exhaustive switch",
            "Pick/Omit/Partial/Record",
            "mapped and template literal types",
            "conditional types and infer",
            "type guards and assertion functions",
            "interface vs type alias",
            "typing API responses with zod or runtime validation",
            "strict null checks migration",
            "typing React props and events",
        ],
    ),
    "React": (
        "tsx",
        [
            "useEffect dependencies and cleanup",
            "useMemo/useCallback: when they help and when they don't",
            "custom hooks for data fetching",
            "Context vs prop drilling vs a state library",
            "React.memo and rerender debugging",
            "controlled vs uncontrolled forms",
            "list keys and reconciliation bugs",
            "race conditions in effects",
            "error boundaries",
            "code splitting with lazy and Suspense",
            "accessible modals and focus management",
        ],
    ),
    "React Native": (
        "tsx",
        [
            "FlatList performance",
            "AsyncStorage vs secure storage for tokens",
            "safe areas and keyboard avoiding",
            "React Navigation stacks, tabs and deep links",
            "image caching and memory",
            "push notifications with Expo",
            "offline-first data sync",
            "platform-specific code",
            "Reanimated vs the Animated API",
            "debugging release-only crashes",
        ],
    ),
    "Node.js": (
        "javascript",
        [
            "Express middleware ordering",
            "streaming large files",
            "Buffer and encoding bugs",
            "cluster vs worker_threads",
            "async errors in Express routes",
            "environment configuration and secrets",
            "graceful shutdown",
            "rate limiting an API",
            "file uploads safely",
            "background jobs with a queue",
            "structured logging",
        ],
    ),
    "Python": (
        "python",
        [
            "asyncio gather, tasks and cancellation",
            "context managers",
            "decorators",
            "generators and itertools",
            "FastAPI request validation and dependency injection",
            "pandas groupby, merge and performance",
            "type hints, Protocol and TypedDict",
            "dataclasses vs pydantic",
            "packaging and virtual environments",
            "subprocess safely",
            "logging configuration",
            "pytest fixtures and parametrize",
        ],
    ),
    "PHP": (
        "php",
        [
            "PDO prepared statements",
            "Composer autoloading",
            "Laravel service container and providers",
            "PSR-12 and PSR-4",
            "traits vs inheritance",
            "password_hash and password_verify",
            "session security and fixation",
            "Laravel Eloquent N+1 queries",
            "file upload validation",
            "building a small REST API in plain PHP",
        ],
    ),
    "SQL": (
        "sql",
        [
            "B-tree index design and composite index order",
            "joins vs subqueries vs EXISTS",
            "transaction isolation levels",
            "reading EXPLAIN plans",
            "window functions",
            "recursive CTEs",
            "normalization vs denormalization",
            "pagination: offset vs keyset",
            "deadlocks",
            "schema migrations without downtime",
            "MySQL vs PostgreSQL differences",
        ],
    ),
    "Architecture": (
        "text",
        [
            "monolith vs microservices for a small team",
            "event-driven architecture and idempotency",
            "domain-driven design boundaries",
            "repository pattern trade-offs",
            "API gateway and BFF",
            "caching with Redis and invalidation",
            "REST vs GraphQL vs tRPC",
            "designing a multi-tenant SaaS schema",
            "background processing and retries",
            "choosing Firebase vs Supabase vs own backend",
        ],
    ),
    "Security": (
        "text",
        [
            "OAuth2 authorization code + PKCE",
            "JWT vs session cookies",
            "XSS prevention",
            "SQL injection",
            "CORS misconfiguration",
            "rate limiting and brute-force protection",
            "encryption at rest and key management",
            "CSRF",
            "secrets in frontend bundles",
            "SSRF",
            "dependency supply-chain risk",
            "secure file uploads",
        ],
    ),
    "Testing": (
        "javascript",
        [
            "unit tests with Jest or Vitest",
            "pytest",
            "integration tests with a real database",
            "Playwright end-to-end tests",
            "mocking vs fakes",
            "test-driven development",
            "flaky tests",
            "testing React components with Testing Library",
            "CI pipelines for tests",
            "what code coverage does and doesn't tell you",
        ],
    ),
    "Algorithms": (
        "python",
        [
            "Big-O analysis of real code",
            "sorting choices",
            "BFS/DFS on trees and graphs",
            "hash maps and collisions",
            "dynamic programming",
            "Dijkstra and shortest paths",
            "linked lists",
            "binary search variants",
            "two pointers and sliding window",
            "heaps and top-k",
            "tries",
        ],
    ),
    "Debugging": (
        "text",
        [
            "memory leaks in Node and the browser",
            "race conditions",
            "reading logs and traces",
            "Chrome DevTools performance profiling",
            "remote debugging",
            "reading stack traces",
            "heisenbugs",
            "bisecting with git bisect",
            "CORS errors",
            "works locally but fails in production",
        ],
    ),
    "Code review": (
        "text",
        [
            "spotting N+1 queries",
            "suggesting cleaner abstractions",
            "security issues in a diff",
            "naming and readability",
            "error handling gaps",
            "over-engineering",
            "refactoring legacy code safely",
            "reviewing tests",
            "API design in a PR",
        ],
    ),
    "AI engineering": (
        "python",
        [
            "tool calling with JSON schemas",
            "validating LLM output",
            "prompt design for code generation",
            "evaluating generated code",
            "sandboxing model-generated code",
            "human-in-the-loop approval",
            "prompt injection defense",
            "RAG pipelines",
            "streaming responses to a UI",
            "cost and latency budgeting",
            "fine-tuning vs RAG vs prompting",
        ],
    ),
    "Research AI": (
        "python",
        [
            "designing a web research agent loop",
            "search APIs (Tavily, You.com) vs scraping",
            "scraping JS-heavy sites (Firecrawl, Playwright)",
            "embeddings and semantic search (Jina)",
            "chunking strategies",
            "query expansion and multi-hop search",
            "cross-checking conflicting sources",
            "citation tracking",
            "context-window management",
            "hallucination detection",
            "structured extraction from messy HTML",
            "rate limits, retries and caching for crawlers",
            "tracing agents with Langfuse",
            "writing a research report from findings",
        ],
    ),
    "Reasoning": (
        "text",
        [
            "breaking an ambiguous request into steps",
            "checking an answer by an independent method",
            "estimating with Fermi reasoning",
            "finding the flaw in an argument",
            "constraint puzzles",
            "probability and expected value",
            "choosing between designs under uncertainty",
            "planning a multi-step migration",
            "logic in code (invariants, pre/postconditions)",
            "explaining a bug's root cause from symptoms",
        ],
    ),
}

TASK_KINDS = [
    "implement: ask for working code for a specific, realistic requirement",
    "debug: include a short buggy snippet and/or an error message and ask what is wrong",
    "review: include a code snippet (10-40 lines) and ask for a code review",
    "explain: ask a conceptual 'why/how/when' question a working developer would ask",
    "design: describe a small real system or feature and ask for a design with trade-offs",
    "compare: ask to choose between two approaches for a stated situation",
]

# ---------------------------------------------------------------------------
# Teacher providers (OpenAI-compatible chat endpoints)
# ---------------------------------------------------------------------------


def load_env(path=ROOT / ".env"):
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


class Provider:
    def __init__(self, name, base_url, key_env, model_env, default_model, extra=None):
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.key = os.environ.get(key_env, "")
        self.model = os.environ.get(model_env) or default_model
        self.extra = extra or {}
        self.cooldown_until = 0.0
        self.lock = threading.Lock()

    @property
    def available(self):
        return bool(self.key) and time.time() >= self.cooldown_until

    def chat(self, messages, max_tokens, temperature):
        r = requests.post(
            f"{self.base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {self.key}",
                "Content-Type": "application/json",
            },
            # Both teachers are reasoning models whose hidden thinking counts
            # toward max_tokens, so leave generous headroom; the style prompt
            # keeps the visible answer short.
            json={
                "model": self.model,
                "messages": messages,
                "max_tokens": max(max_tokens, 8000),
                "temperature": temperature,
                **self.extra,
            },
            timeout=180,
        )
        if r.status_code == 429 or r.status_code >= 500:
            wait = float(r.headers.get("retry-after", 0) or 0) or 20.0
            with self.lock:
                self.cooldown_until = time.time() + min(wait, 120)
            raise RuntimeError(f"{self.name} {r.status_code}")
        if r.status_code != 200:
            raise RuntimeError(f"{self.name} {r.status_code}: {r.text[:300]}")
        data = r.json()
        choice = data["choices"][0]
        content = (choice["message"].get("content") or "").strip()
        if choice.get("finish_reason") == "length":
            raise RuntimeError(f"{self.name} truncated (finish_reason=length)")
        if not content:
            raise RuntimeError(f"{self.name} empty content")
        return content


def make_providers(only=None):
    ps = [
        Provider(
            "groq",
            "https://api.groq.com/openai/v1",
            "GROQ_API_KEY",
            "GROQ_MODEL",
            "openai/gpt-oss-120b",
            extra={"reasoning_effort": "medium"},
        ),
        Provider(
            "nvidia",
            os.environ.get("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1"),
            "NVIDIA_API_KEY",
            "NVIDIA_MODEL",
            "nvidia/nemotron-3.5-super-vl-120b-a12b",
        ),
        Provider(
            "openrouter",
            "https://openrouter.ai/api/v1",
            "OPENROUTER_API_KEY",
            "OPENROUTER_MODEL",
            "z-ai/glm-5.3-prime",
        ),
    ]
    ps = [p for p in ps if p.key]
    if only:
        ps = [p for p in ps if p.name in only]
    if not ps:
        sys.exit(
            "No teacher provider keys found in .env (GROQ_API_KEY / NVIDIA_API_KEY / OPENROUTER_API_KEY)."
        )
    return ps


def ask(providers, messages, max_tokens=2500, temperature=0.7, attempts=6):
    """Try providers in rotation, backing off on rate limits."""
    last = None
    for attempt in range(attempts):
        order = providers[:]
        random.shuffle(order)
        order.sort(key=lambda p: not p.available)
        for p in order:
            if not p.available:
                continue
            try:
                return p.chat(messages, max_tokens, temperature), f"{p.name}:{p.model}"
            except Exception as e:  # noqa: BLE001
                last = e
        soonest = min(p.cooldown_until for p in providers) - time.time()
        time.sleep(max(2.0, min(soonest, 60)) + attempt)
    raise RuntimeError(f"all providers failed: {last}")


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def read_jsonl(path):
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line:
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                pass
    return out


_write_lock = threading.Lock()


def append_jsonl(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with _write_lock, path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(obj, ensure_ascii=False) + "\n")


def h(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def extract_json_array(text):
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    start, end = text.find("["), text.rfind("]")
    if start == -1 or end == -1:
        raise ValueError("no JSON array in response")
    return json.loads(text[start : end + 1])


# ---------------------------------------------------------------------------
# Stage 1: tasks
# ---------------------------------------------------------------------------

TASK_PROMPT = """You are writing realistic user requests for training a software-engineering assistant.

Category: {category}
Topic: {topic}
Main language/format: {lang}

Write {n} DIFFERENT requests a working developer would actually send about this topic.
Spread them across these kinds (roughly evenly):
{kinds}

Rules:
- Each request must be self-contained. If it needs code, include the code inside the request (use markdown fences with the right language tag).
- Vary difficulty (beginner to senior), tone (terse, detailed, frustrated), and concrete context (an online store, a school portal, a chat app, a data pipeline, a mobile app...).
- No two requests may ask essentially the same thing. Avoid generic phrasing like "Explain X with a code example".
- Requests should be answerable in under 700 words.
- Never mention that this is for training data.

Return ONLY a JSON array of objects: [{{"kind": "implement|debug|review|explain|design|compare", "prompt": "..."}}]"""


def stage_tasks(args, providers):
    existing = read_jsonl(TASKS_FILE)
    done_topics = {(t["category"], t["topic"]) for t in existing}
    jobs = [
        (c, lang, t)
        for c, (lang, topics) in CATEGORIES.items()
        for t in topics
        if (c, t) not in done_topics
    ]
    print(
        f"topics total={sum(len(v[1]) for v in CATEGORIES.values())} already done={len(done_topics)} to do={len(jobs)}"
    )

    def run(job):
        c, lang, t = job
        prompt = TASK_PROMPT.format(
            category=c,
            topic=t,
            lang=lang,
            n=args.per_topic,
            kinds="\n".join(f"- {k}" for k in TASK_KINDS),
        )
        for _ in range(3):
            text, teacher = ask(
                providers,
                [{"role": "user", "content": prompt}],
                max_tokens=6000,
                temperature=0.9,
            )
            try:
                items = extract_json_array(text)
                break
            except Exception:  # noqa: BLE001
                items = None
        if not items:
            return c, t, 0
        n = 0
        for it in items:
            p = (it.get("prompt") or "").strip() if isinstance(it, dict) else ""
            if len(p) < 25:
                continue
            append_jsonl(
                TASKS_FILE,
                {
                    "task_id": h(c + t + p),
                    "category": c,
                    "topic": t,
                    "lang": lang,
                    "kind": it.get("kind", "?"),
                    "prompt": p,
                    "teacher": teacher,
                },
            )
            n += 1
        return c, t, n

    with ThreadPoolExecutor(args.workers) as ex:
        for fut in as_completed([ex.submit(run, j) for j in jobs]):
            try:
                c, t, n = fut.result()
                print(f"  [{c}] {t}: {n} tasks")
            except Exception as e:  # noqa: BLE001
                print("  task generation failed:", e)


# ---------------------------------------------------------------------------
# Stage 2: answers
# ---------------------------------------------------------------------------

ANSWER_STYLE = """You are Moxie, a software engineering and research assistant built by King Jethro.

How you answer:
- Lead with the answer or the fix. No preamble, no restating the question, no "Great question".
- Code goes in fenced blocks with the correct language tag (```python, ```ts, ```tsx, ```php, ```sql, ```bash ...). Code must be complete enough to run or paste, and correct.
- Explain WHY, briefly: the cause of a bug, the reason for a design choice, the trade-off.
- Mention edge cases and pitfalls only when they are real for this case. Never pad with generic lists.
- When useful, end with how to verify (a test, a command, what to look for).
- If something depends on a library version or an API you are not certain of, say so instead of inventing it.
- For reviews: list concrete issues ordered by severity, each with the fix.
- Plain, direct English. Headings only if the answer is long. Keep it under 650 words.
- You are Moxie. Never say you are ChatGPT, GPT, Claude, Gemini, Qwen, Nemotron, GLM or made by OpenAI/Anthropic/Google/NVIDIA."""


def stage_answers(args, providers):
    tasks = read_jsonl(TASKS_FILE)
    done = {a["task_id"] for a in read_jsonl(ANSWERS_FILE)}
    todo = [t for t in tasks if t["task_id"] not in done]
    random.Random(0).shuffle(todo)
    if args.limit:
        todo = todo[: args.limit]
    print(f"tasks={len(tasks)} answered={len(done)} to do now={len(todo)}")
    started = time.time()
    count = [0]

    def run(t):
        text, teacher = ask(
            providers,
            [
                {"role": "system", "content": ANSWER_STYLE},
                {"role": "user", "content": t["prompt"]},
            ],
            max_tokens=3000,
            temperature=0.4,
        )
        append_jsonl(
            ANSWERS_FILE, {"task_id": t["task_id"], "answer": text, "teacher": teacher}
        )
        return t

    with ThreadPoolExecutor(args.workers) as ex:
        futs = [ex.submit(run, t) for t in todo]
        for fut in as_completed(futs):
            try:
                fut.result()
                count[0] += 1
                if count[0] % 25 == 0 or count[0] == len(todo):
                    rate = count[0] / max(1, time.time() - started) * 60
                    print(
                        f"  answered {count[0]}/{len(todo)}  ({rate:.1f}/min)",
                        flush=True,
                    )
            except Exception as e:  # noqa: BLE001
                print("  answer failed:", e, flush=True)


# ---------------------------------------------------------------------------
# Stage 3: quality checks + build
# ---------------------------------------------------------------------------

FENCE = re.compile(r"```([\w+#.-]*)[^\n]*\n(.*?)```", re.S)
BAD_PHRASES = [
    "as an ai language model",
    "i'm chatgpt",
    "i am chatgpt",
    "developed by openai",
    "created by openai",
    "made by anthropic",
    "i am claude",
    "i'm claude",
    "i am gemini",
    "i'm gemini",
    "i am qwen",
    "i'm qwen",
    "trained by google",
    "i am nemotron",
    "i'm nemotron",
    "i'm glm",
    "generic code for",
    "generic explanation",
    "i cannot help with",
    "i can't help with that",
]
NODE = None


def node_bin():
    global NODE
    if NODE is None:
        try:
            NODE = (
                subprocess.run(
                    ["bash", "-lc", "command -v node"], capture_output=True, text=True
                ).stdout.strip()
                or ""
            )
        except Exception:  # noqa: BLE001
            NODE = ""
    return NODE


def check_python(code):
    if "..." in code and len(code) < 120:
        return True  # tiny illustrative fragment
    try:
        ast.parse(code)
        return True
    except SyntaxError:
        # Interactive transcripts (>>>) and shell-ish snippets are not modules.
        return code.lstrip().startswith((">>>", "$", "pip ", "python "))


def check_js(code):
    nb = node_bin()
    if not nb or "<" in code:  # skip JSX
        return True
    for ext in (".mjs", ".cjs"):
        with tempfile.NamedTemporaryFile("w", suffix=ext, delete=False) as f:
            f.write(code)
            path = f.name
        try:
            r = subprocess.run(
                [nb, "--check", path], capture_output=True, text=True, timeout=10
            )
            if r.returncode == 0:
                return True
        finally:
            os.unlink(path)
    return False


def quality(task, answer):
    """Return None if OK, else a reason string."""
    a = answer.strip()
    low = a.lower()
    if len(a) < 250:
        return "too_short"
    if len(a) > 7000:
        return "too_long"  # would overflow the 2,048-token training window
    for p in BAD_PHRASES:
        if p in low:
            return f"bad_phrase:{p}"
    if a.count("```") % 2:
        return "unclosed_fence"
    if "<think>" in low or "</think>" in low:
        return "leaked_reasoning"
    blocks = FENCE.findall(a)
    if task["kind"] in ("implement", "debug") and task["lang"] != "text" and not blocks:
        return "missing_code"
    for tag, code in blocks:
        tag = tag.lower()
        if tag in ("python", "py") and not check_python(code):
            return "python_syntax"
        if tag in ("javascript", "js", "mjs", "cjs") and not check_js(code):
            return "js_syntax"
    return None


def stage_build(args, _providers=None):
    tasks = {t["task_id"]: t for t in read_jsonl(TASKS_FILE)}
    answers = read_jsonl(ANSWERS_FILE)
    REJECTS_FILE.unlink(missing_ok=True)

    rows, seen_prompts, reasons = [], set(), {}
    for a in answers:
        t = tasks.get(a["task_id"])
        if not t:
            continue
        key = re.sub(r"\W+", " ", t["prompt"].lower()).strip()
        if key in seen_prompts:
            reasons["duplicate_prompt"] = reasons.get("duplicate_prompt", 0) + 1
            continue
        why = quality(t, a["answer"])
        if why:
            reasons[why.split(":")[0]] = reasons.get(why.split(":")[0], 0) + 1
            append_jsonl(
                REJECTS_FILE,
                {"task_id": t["task_id"], "reason": why, "prompt": t["prompt"][:300]},
            )
            continue
        seen_prompts.add(key)
        rows.append(
            {
                "id": f"{t['category'].lower().replace(' ', '_')}_{t['task_id']}",
                "category": t["category"],
                "topic": t["topic"],
                "kind": t["kind"],
                "source": f"distilled:{a['teacher']}",
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": t["prompt"]},
                    {"role": "assistant", "content": a["answer"].strip()},
                ],
            }
        )

    ident = identity_rows() + creator_rows()
    for i, r in enumerate(ident):
        kind = r["category"].lower()
        r.update({"id": f"{kind}_{i:04d}", "kind": kind, "source": "handwritten"})
    rows.extend(ident)
    random.Random(3407).shuffle(rows)

    with OUT_FILE.open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    by_cat, by_kind, by_teacher = {}, {}, {}
    for r in rows:
        by_cat[r["category"]] = by_cat.get(r["category"], 0) + 1
        by_kind[r["kind"]] = by_kind.get(r["kind"], 0) + 1
        by_teacher[r["source"]] = by_teacher.get(r["source"], 0) + 1
    manifest = {
        "dataset_name": "Moxie Engineering & Research Dataset",
        "version": "2.0.0",
        "built": time.strftime("%Y-%m-%d"),
        "total_examples": len(rows),
        "answers_considered": len(answers),
        "rejected": reasons,
        "by_category": dict(sorted(by_cat.items())),
        "by_kind": dict(sorted(by_kind.items())),
        "by_source": by_teacher,
        "system_prompt": SYSTEM_PROMPT,
        "provenance": (
            "Task prompts and answers distilled from open-weight teacher models (see by_source), "
            "filtered by automatic checks (length, code-fence balance, Python ast.parse, node --check for JS, "
            "refusal and wrong-identity phrases, prompt dedup). Identity rows are hand-written in moxie_identity.py. "
            "Automatic checks catch syntax, not logic: spot-review samples before release."
        ),
        "teacher_licenses": {
            "openai/gpt-oss-120b": "Apache-2.0",
            "nvidia/nemotron": "NVIDIA Open Model License",
            "z-ai/glm": "MIT",
        },
    }
    MANIFEST_FILE.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(
        json.dumps(
            {
                k: manifest[k]
                for k in (
                    "total_examples",
                    "answers_considered",
                    "rejected",
                    "by_category",
                )
            },
            indent=2,
        )
    )
    print(f"wrote {OUT_FILE} and {MANIFEST_FILE}")


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("stage", choices=["tasks", "answers", "build", "all"])
    ap.add_argument(
        "--per-topic",
        type=int,
        default=16,
        help="tasks per topic (default 16; ~180 topics)",
    )
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument(
        "--limit", type=int, default=0, help="answer at most N tasks this run"
    )
    ap.add_argument(
        "--providers", default="", help="comma list to restrict: groq,nvidia,openrouter"
    )
    args = ap.parse_args()

    load_env()
    if args.stage == "build":
        return stage_build(args)
    providers = make_providers([p for p in args.providers.split(",") if p] or None)
    print("teachers:", ", ".join(f"{p.name}:{p.model}" for p in providers))
    if args.stage in ("tasks", "all"):
        stage_tasks(args, providers)
    if args.stage in ("answers", "all"):
        stage_answers(args, providers)
    if args.stage in ("build", "all"):
        stage_build(args)


if __name__ == "__main__":
    main()
