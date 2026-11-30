import "server-only";
import { z } from "zod";
import { readJson } from "../generated";
import { finalAnswer } from "./assistant-output";
/**
 * Moxie model router.
 *
 * Moxie 0.1 is our custom Qwen2.5-Coder fine-tune for research & development,
 * published as GGUF on Hugging Face (KingJet999/Moxie0.1). We do not have GPU
 * infrastructure to self-host it during the hackathon, so live inference routes
 * through the provisioned provider APIs with automatic fallback:
 *
 *   1. Groq        - GROQ_MODEL (openai/gpt-oss-120b): fast chat default
 *   2. Gemini      - GEMINI_MODEL (gemini-2.5-flash): long-context synthesis
 *   3. NVIDIA NIM  - NVIDIA_MODEL: deep reasoning fallback
 *   4. Neon AI GW  - OpenAI-compatible gateway fallback
 *
 * Set MOXIE_SELF_HOSTED_URL to an OpenAI-compatible endpoint (e.g. Ollama
 * serving the GGUF) to plug the real Moxie weights in with zero refactoring.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface StreamMeta {
  provider: string;
  model: string;
  fellBack?: boolean;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "meta"; meta: StreamMeta }
  | { type: "error"; message: string };

const GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const NVIDIA_MODEL =
  process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3.5-super-vl-120b-a12b";
const SELF_HOSTED_URL = process.env.MOXIE_SELF_HOSTED_URL;
const SELF_HOSTED_MODEL = process.env.MOXIE_SELF_HOSTED_MODEL ?? "moxie0.1";

function has(key: string) {
  return Boolean(process.env[key]);
}

export type ModelAttempt = StreamMeta & { status: "completed" | "error" };
export type ModelOptions = {
  maxTokens?: number;
  signal?: AbortSignal;
  prefer?: string;
  task?: "planning" | "synthesis";
  onAttempt?: (attempt: ModelAttempt) => void;
};
type StreamOptions = ModelOptions & {
  json?: boolean;
  schema?: Record<string, unknown>;
  onUsage?: (input?: number, output?: number) => void;
};

function format(opts?: StreamOptions) {
  if (opts?.schema)
    return {
      type: "json_schema" as const,
      json_schema: { name: "moxie_result", schema: opts.schema },
    };
  if (opts?.json) return { type: "json_object" as const };
}

interface Provider {
  name: string;
  model: string;
  stream(
    messages: ChatMessage[],
    opts?: StreamOptions,
  ): AsyncGenerator<string, void, void>;
}

async function* groqStream(messages: ChatMessage[], opts?: StreamOptions) {
  const { default: Groq } = await import("groq-sdk");
  const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
    timeout: 30000,
    maxRetries: 0,
  });
  const params = {
    model: GROQ_MODEL,
    messages,
    temperature: 0.6,
    max_tokens: opts?.maxTokens ?? 4096,
    response_format: format(opts),
  };
  if (opts?.json) {
    // Groq's schema-constrained completions are non-streaming.
    const res = await groq.chat.completions.create(params, {
      signal: opts.signal,
    });
    opts.onUsage?.(res.usage?.prompt_tokens, res.usage?.completion_tokens);
    yield res.choices[0]?.message.content ?? "";
    return;
  }
  const res = await groq.chat.completions.create(
    { ...params, stream: true },
    { signal: opts?.signal },
  );
  for await (const chunk of res) {
    const usage = chunk.x_groq?.usage;
    if (usage) opts?.onUsage?.(usage.prompt_tokens, usage.completion_tokens);
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield text;
  }
}

async function* geminiStream(messages: ChatMessage[], opts?: StreamOptions) {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 30000 },
  });
  const system = messages.find((m) => m.role === "system")?.content;
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: m.content }],
    }));
  const res = await ai.models.generateContentStream({
    model: GEMINI_MODEL,
    contents,
    config: {
      systemInstruction: system,
      abortSignal: opts?.signal,
      temperature: 0.6,
      maxOutputTokens: opts?.maxTokens ?? 4096,
      ...(opts?.json
        ? {
            responseMimeType: "application/json",
            responseJsonSchema: opts.schema,
          }
        : {}),
    },
  });
  for await (const chunk of res) {
    const usage = chunk.usageMetadata;
    if (usage)
      opts?.onUsage?.(usage.promptTokenCount, usage.candidatesTokenCount);
    const text = chunk.text;
    if (text) yield text;
  }
}

async function* openAiCompatStream(
  baseURL: string,
  apiKey: string | undefined,
  model: string,
  messages: ChatMessage[],
  opts?: StreamOptions,
) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({
    apiKey: apiKey || "local",
    baseURL,
    timeout: 40000,
    maxRetries: 0,
  });
  const params = {
    model,
    messages,
    temperature: 0.6,
    max_tokens: opts?.maxTokens ?? 4096,
    response_format: format(opts),
  };
  if (opts?.json) {
    const res = await client.chat.completions.create(params, {
      signal: opts.signal,
    });
    opts.onUsage?.(res.usage?.prompt_tokens, res.usage?.completion_tokens);
    yield res.choices[0]?.message.content ?? "";
    return;
  }
  const stream = (usage: boolean) =>
    client.chat.completions.create(
      {
        ...params,
        stream: true,
        ...(usage && { stream_options: { include_usage: true } }),
      },
      { signal: opts?.signal },
    );
  const res = await stream(true).catch((error) => {
    if (!unsupportedOption(error)) throw error;
    return stream(false);
  });
  for await (const chunk of res) {
    if (chunk.usage)
      opts?.onUsage?.(chunk.usage.prompt_tokens, chunk.usage.completion_tokens);
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield text;
  }
}

function providers(): Provider[] {
  const list: Provider[] = [];
  if (SELF_HOSTED_URL) {
    list.push({
      name: "moxie-self-hosted",
      model: SELF_HOSTED_MODEL,
      stream: (m, o) =>
        openAiCompatStream(
          SELF_HOSTED_URL,
          process.env.MOXIE_SELF_HOSTED_API_KEY,
          SELF_HOSTED_MODEL,
          m,
          o,
        ),
    });
  }
  if (has("GROQ_API_KEY")) {
    list.push({ name: "groq", model: GROQ_MODEL, stream: groqStream });
  }
  if (has("GEMINI_API_KEY")) {
    list.push({ name: "gemini", model: GEMINI_MODEL, stream: geminiStream });
  }
  if (has("NVIDIA_API_KEY") && process.env.NVIDIA_BASE_URL) {
    list.push({
      name: "nvidia",
      model: NVIDIA_MODEL,
      stream: (m, o) =>
        openAiCompatStream(
          process.env.NVIDIA_BASE_URL!,
          process.env.NVIDIA_API_KEY,
          NVIDIA_MODEL,
          m,
          o,
        ),
    });
  }
  if (has("NEON_AI_GATEWAY_TOKEN") && process.env.NEON_AI_GATEWAY_BASE_URL) {
    list.push({
      name: "neon-ai-gateway",
      model: process.env.NEON_AI_GATEWAY_MODEL ?? "gpt-5-mini",
      stream: (m, o) =>
        openAiCompatStream(
          process.env.NEON_AI_GATEWAY_BASE_URL!.replace(/\/v1\/?$|\/$/, "") +
            "/v1",
          process.env.NEON_AI_GATEWAY_TOKEN,
          process.env.NEON_AI_GATEWAY_MODEL ?? "gpt-5-mini",
          m,
          o,
        ),
    });
  }
  return list;
}

/**
 * In-memory circuit breaker: a provider that fails before producing output is
 * skipped for a cooldown that grows with consecutive failures, so one sick
 * provider does not add a guaranteed timeout to every request.
 */
const breaker = new Map<string, { fails: number; openUntil: number }>();
const BREAKER_THRESHOLD = 2;
const BREAKER_BASE_MS = 30000;
const BREAKER_MAX_MS = 300000;

function providerUsable(p: Provider) {
  const b = breaker.get(p.name);
  return !b || b.openUntil <= Date.now();
}

function recordOutcome(p: Provider, ok: boolean) {
  const b = breaker.get(p.name) ?? { fails: 0, openUntil: 0 };
  if (ok) {
    b.fails = 0;
    b.openUntil = 0;
  } else {
    b.fails += 1;
    if (b.fails >= BREAKER_THRESHOLD)
      b.openUntil =
        Date.now() +
        Math.min(
          BREAKER_BASE_MS * 2 ** (b.fails - BREAKER_THRESHOLD),
          BREAKER_MAX_MS,
        );
  }
  breaker.set(p.name, b);
}

/** Configured providers minus circuit-open ones, ordered by `prefer`. */
function unsupportedOption(error: unknown) {
  const status = (error as { status?: number })?.status;
  return status === 400 || status === 422;
}

function chainFor(messages: ChatMessage[], opts?: ModelOptions) {
  const long = messages.reduce((n, m) => n + m.content.length, 0) > 24000;
  const prefer =
    opts?.prefer ??
    (opts?.task === "planning"
      ? process.env.MOXIE_PLANNING_PROVIDER || "groq"
      : opts?.task === "synthesis"
        ? process.env.MOXIE_SYNTHESIS_PROVIDER || "gemini"
        : long
          ? process.env.MOXIE_LONG_CONTEXT_PROVIDER || "gemini"
          : undefined);
  const all = providers();
  const usable = all.filter(providerUsable);
  // If every provider is cooling down, try them all rather than failing fast.
  const list = usable.length ? usable : all;
  if (prefer && !SELF_HOSTED_URL)
    list.sort((a, b) => Number(b.name === prefer) - Number(a.name === prefer));
  return list;
}

/**
 * Stream a chat reply, falling back across providers on failure.
 * Yields delta events, then exactly one meta event, or an error event.
 */
export async function* streamMoxieReply(
  messages: ChatMessage[],
  opts?: StreamOptions,
): AsyncGenerator<StreamEvent, void, void> {
  const chain = chainFor(messages, opts);
  if (chain.length === 0) {
    yield {
      type: "error",
      message:
        "No AI provider is configured. Set GROQ_API_KEY, GEMINI_API_KEY, or NVIDIA_API_KEY in .env.",
    };
    return;
  }

  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    const started = Date.now();
    const meta: StreamMeta = {
      provider: p.name,
      model: p.model,
      fellBack: i > 0,
    };
    const gen = finalAnswer(
      p.stream(messages, {
        ...opts,
        onUsage(inputTokens, outputTokens) {
          if (inputTokens !== undefined) meta.inputTokens = inputTokens;
          if (outputTokens !== undefined) meta.outputTokens = outputTokens;
        },
      }),
    );
    let yielded = false;
    try {
      for await (const text of gen) {
        yielded = true;
        yield { type: "delta", text };
      }
      if (!yielded) throw Error("Empty reply");
      recordOutcome(p, true);
      meta.latencyMs = Date.now() - started;
      opts?.onAttempt?.({ ...meta, status: "completed" });
      yield { type: "meta", meta };
      return;
    } catch {
      opts?.onAttempt?.({
        ...meta,
        status: "error",
        latencyMs: Date.now() - started,
      });
      if (opts?.signal?.aborted) {
        yield {
          type: "error",
          message: "The answer timed out. You can retry this turn.",
        };
        return;
      }
      // If we already streamed partial output, don't silently restart mid-answer.
      if (yielded) {
        yield {
          type: "error",
          message: "The reply was interrupted. Please try again.",
        };
        return;
      }
      recordOutcome(p, false);
      console.warn("[moxie] provider unavailable:", p.name);
    }
  }
  yield {
    type: "error",
    message:
      "The configured AI providers are unavailable. Your notebook is saved. Try again shortly.",
  };
}

/** Non-streaming completion used for structured generation (outline, study artifacts). */
export async function completeMoxie(
  messages: ChatMessage[],
  opts: ModelOptions & { schema?: z.ZodType } = {},
) {
  const chain = chainFor(messages, opts);
  const schema = opts.schema?.toJSONSchema({ io: "input", target: "draft-7" });
  if (schema) delete schema.$schema;
  for (const [i, p] of chain.entries()) {
    const started = Date.now();
    const meta: StreamMeta = {
      provider: p.name,
      model: p.model,
      fellBack: i > 0,
    };
    const common = {
      ...opts,
      onUsage(inputTokens?: number, outputTokens?: number) {
        if (inputTokens !== undefined) meta.inputTokens = inputTokens;
        if (outputTokens !== undefined) meta.outputTokens = outputTokens;
      },
    };
    let validating = false;
    try {
      let text = "";
      // Compatible endpoints support different response formats. Downgrade
      // only on a format rejection, and validate every representation locally.
      const formats = schema
        ? [
            { json: true, schema },
            { json: true, schema: undefined },
            { schema: undefined },
          ]
        : [{ schema: undefined }];
      for (const [index, responseFormat] of formats.entries()) {
        opts.signal?.throwIfAborted();
        try {
          text = "";
          for await (const part of finalAnswer(
            p.stream(messages, { ...common, ...responseFormat }),
          ))
            text += part;
          break;
        } catch (error) {
          if (index === formats.length - 1 || !unsupportedOption(error))
            throw error;
        }
      }
      if (!text.trim()) throw Error("Empty draft");
      validating = true;
      if (opts.schema) opts.schema.parse(readJson(text));
      recordOutcome(p, true);
      meta.latencyMs = Date.now() - started;
      opts.onAttempt?.({ ...meta, status: "completed" });
      return { ...meta, text };
    } catch {
      opts.onAttempt?.({
        ...meta,
        status: "error",
        latencyMs: Date.now() - started,
      });
      if (opts.signal?.aborted) throw Error("The draft timed out.");
      if (!validating) recordOutcome(p, false);
    }
  }
  throw Error(
    "The configured providers could not produce a complete draft. Try again.",
  );
}
