import type { ToolTrace } from "../types";

export function readKey(address: string) {
  const u = new URL(address);
  u.hash = "";
  if (u.pathname !== "/") u.pathname = u.pathname.replace(/\/+$/, "");
  return u.href;
}

// Keep the opening for provenance and the best matching passage, including
// the last possible window when the document length is not a multiple of it.
export function excerptFor(text: string, limit: number, question: string) {
  if (text.length <= limit) return text;
  const head = Math.floor(limit / 3);
  const size = limit - head - 3;
  const terms = [
    ...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []),
  ]
    .filter(
      (term) =>
        !/^(the|and|for|what|from|this|that|file|with|about|which|does|these|give|using|attached|source|summarize|please)$/.test(
          term,
        ),
    )
    .slice(0, 32);
  const last = text.length - size;
  let best = head,
    bestScore = -1;
  for (
    let start = head;
    ;
    start = Math.min(last, start + Math.max(1, Math.floor(size / 2)))
  ) {
    const passage = text.slice(start, start + size).toLowerCase();
    const score = terms.reduce(
      (n, term) => n + Number(passage.includes(term)),
      0,
    );
    if (score > bestScore) {
      best = start;
      bestScore = score;
    }
    if (start === last) break;
  }
  return text.slice(0, head) + "\n…\n" + text.slice(best, best + size);
}

type Evidence = { url: string; evidenceKind: "snippet" | "page" | "document" };

// Interleave research angles so a full first page of snippets cannot crowd
// out a later investigation. Upgrade a duplicated snippet to the actual text.
export function selectEvidence<T extends Evidence>(
  rounds: T[][],
  limit = 12,
  direct: string[] = [],
) {
  const sources = new Map<string, T>();
  for (let i = 0; rounds.some((round) => i < round.length); i++) {
    for (const round of rounds) {
      const hit = round[i];
      if (!hit) continue;
      const key = readKey(hit.url);
      const prior = sources.get(key);
      if (
        !prior ||
        (prior.evidenceKind === "snippet" && hit.evidenceKind !== "snippet")
      )
        sources.set(key, hit);
    }
  }
  const directKeys = new Set(direct.map(readKey));
  const priority = (hit: T) =>
    Number(directKeys.has(readKey(hit.url))) * 2 +
    Number(hit.evidenceKind !== "snippet");
  return [...sources.values()]
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, limit);
}

export function modeTrace(deep: boolean): ToolTrace {
  return {
    tool: "mode",
    query: deep ? "deep" : "standard",
    provider: "request",
    status: "completed",
  };
}

export function turnIsDeep(
  user: { toolTraces: ToolTrace[] },
  reply?: { toolTraces: ToolTrace[] },
) {
  const mode =
    user.toolTraces.find((t) => t.tool === "mode") ??
    reply?.toolTraces.find((t) => t.tool === "mode");
  return mode?.query === "deep";
}

export function researchMemory(rows: { toolTraces: ToolTrace[] }[]) {
  const queries = new Set<string>(),
    read = new Set<string>(),
    gaps = new Map<string, boolean>();
  let topic: string | undefined;
  const dead = new Set<string>();
  for (const { toolTraces } of rows) {
    topic ??=
      toolTraces.find((t) => t.tool === "public_topic")?.query ??
      toolTraces.find(
        (t) => t.tool === "search" && t.status === "completed" && t.count !== 0,
      )?.query;
    for (const t of toolTraces) {
      if (t.tool === "search") {
        queries.add(t.query);
        if (t.status === "error" || t.count === 0) dead.add(t.query);
      }
      if ((t.tool === "gap" || t.tool === "gap_resolved") && !gaps.has(t.query))
        gaps.set(t.query, t.tool === "gap");
      if (
        t.tool === "read" &&
        t.status === "completed" &&
        t.query.startsWith("http")
      )
        read.add(t.query);
    }
  }
  // One provider may fail on a query that other providers answered.
  for (const { toolTraces } of rows)
    for (const t of toolTraces)
      if (t.tool === "search" && (t.count ?? 0) > 0) dead.delete(t.query);
  return {
    topic,
    queries: [...queries].slice(0, 12),
    read: [...read].slice(0, 12),
    gaps: [...gaps]
      .filter(([, open]) => open)
      .map(([query]) => query)
      .slice(0, 4),
    dead: [...dead].slice(0, 4),
  };
}

export type SearchHit = {
  title: string;
  url: string;
  snippet: string;
  provider: string;
};
const ACADEMIC_QUERY =
  /\b(papers?|stud(?:y|ies)|trials?|rcts?|meta[- ]?analysis|dois?|journals?|scholar(?:ly)?|pubmed|arxiv|preprints?|peer[- ]reviewed|citations?|literature|systematic reviews?)\b/i;

/**
 * Merge hits from every enabled provider: dedupe by URL, score with
 * reciprocal rank fusion plus query-term overlap, and boost scholarly sources
 * when the question looks academic.
 */
export function mergeHits(
  lists: { provider: string; hits: SearchHit[] }[],
  query: string,
): SearchHit[] {
  const terms = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []),
  ];
  const academic = ACADEMIC_QUERY.test(query);
  const entries = new Map<
    string,
    { hit: SearchHit; rrf: number; overlap: number; providers: string[] }
  >();
  for (const { provider, hits } of lists) {
    const seen = new Set<string>();
    hits.forEach((h, rank) => {
      const key = readKey(h.url);
      if (seen.has(key)) return;
      seen.add(key);
      const text = (h.title + " " + h.snippet).toLowerCase();
      const overlap = terms.reduce((n, t) => n + Number(text.includes(t)), 0);
      const current = entries.get(key);
      if (current) {
        if (h.snippet.length > current.hit.snippet.length) current.hit = h;
        current.rrf += 1 / (60 + rank);
        current.overlap = Math.max(current.overlap, overlap);
        if (!current.providers.includes(provider))
          current.providers.push(provider);
      } else {
        entries.set(key, {
          hit: h,
          rrf: 1 / (60 + rank),
          overlap,
          providers: [provider],
        });
      }
    });
  }
  return [...entries.values()]
    .map((e) => {
      let score = e.rrf * (1 + 0.12 * Math.min(e.overlap, 8));
      if (academic && e.providers.includes("Crossref")) score *= 1.5;
      return { hit: e.hit, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.hit);
}
