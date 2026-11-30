import assert from "node:assert/strict";
import { test } from "node:test";
import { researchRequest, publicPage } from "../lib/ai/research-input.ts";
import { citedAnswer, finalAnswer } from "../lib/ai/assistant-output.ts";

test("research excludes filenames, credentials and private links", () => {
  const request = researchRequest(
    "Compare plant growth in Field [notes](1).pdf. Authorization: Bearer example-private-token. " +
      "Contact someone@example.org. Read https://example.org/plants#notes and https://example.org/data?token=private.",
    ["Field [notes](1).pdf"],
  );
  assert.match(request.query, /plant growth/);
  assert.doesNotMatch(
    request.query,
    /field|notes|private|someone|pdf|authorization/i,
  );
  assert.deepEqual(request.direct, ["https://example.org/plants"]);
  assert.equal(
    publicPage("https://example.org/files/sk-examplePrivateToken123"),
    null,
  );
  assert.equal(publicPage("https://localhost/data"), null);
  assert.equal(publicPage("https://user:password@example.org/file"), null);
});

test("an attachment-only request uses a public topic and keeps the question private", () => {
  assert.equal(
    researchRequest("Summarize my files", ["internal.csv"], "School enrolment")
      .query,
    "School enrolment",
  );
  assert.equal(researchRequest("Tell me more", []).generic, true);
});

test("streamed reasoning envelopes stay out of both partial and saved replies", async () => {
  const pieces = async function* (parts) {
    yield* parts;
  };
  const collect = async (parts) => {
    let text = "";
    for await (const piece of finalAnswer(pieces(parts))) text += piece;
    return text;
  };
  assert.equal(
    await collect([" <thi", "nk>private trace", "</thi", "nk>\nPublic answer"]),
    "Public answer",
  );
  assert.equal(await collect(["<analysis>Unfinished internal draft"]), "");
  assert.equal(
    await collect(["<", "main>", "Hello", "</main>"]),
    "<main>Hello</main>",
  );
});

test("only supplied references used by the answer are saved and linked", () => {
  const source = {
    index: 2,
    title: "Real page",
    url: "https://example.org",
    evidenceKind: "page",
  };
  const answer = citedAnswer(
    "Verified [S2](https://invented.example/test). Unsupported [S88].",
    [{ index: 1, title: "Unused" }, source],
  );
  assert.equal(answer.content, "Verified [S2]. Unsupported .");
  assert.deepEqual(answer.citations, [source]);
});

test("corner brackets and grouped citations link back to the referenced files", () => {
  const refs = [
    { index: 1, title: "pilot.txt" },
    { index: 2, title: "Publisher" },
  ];
  const reply = citedAnswer(
    "37 atlases【S1】. Context 【s1, S2, S99】. Again [S2; S1].",
    refs,
  );
  assert.equal(
    reply.content,
    "37 atlases[S1]. Context [S1] [S2]. Again [S2] [S1].",
  );
  assert.deepEqual(reply.citations, refs);
});

test("reading an attachment or a page does not by itself credit either as a citation", () => {
  const content = "The pilot recorded 37 atlases.";
  const result = citedAnswer(content, [
    { index: 1, title: "Pilot notes", evidenceKind: "attachment" },
    { index: 2, title: "Library statistics", evidenceKind: "page" },
  ]);
  assert.deepEqual(result, { content, citations: [] });
});

test("model-proposed searches use the public query boundary and cannot submit a URL", async () => {
  const { publicSearchQuery } = await import("../lib/ai/research-input.ts");
  assert.equal(publicSearchQuery("https://example.org/reading"), "");
  assert.equal(
    publicSearchQuery(
      "share notes.pdf with student@example.org about textbook access",
    ),
    "share textbook access",
  );
  assert.doesNotMatch(
    publicSearchQuery("literacy API_KEY=private-value"),
    /private|api.key/i,
  );
});

test("fresh page text replaces a duplicate snippet and later research angles survive the evidence cap", async () => {
  const { selectEvidence, readKey, mergeHits } =
    await import("../lib/ai/research-evidence.ts");
  const snippet = (url) => ({ url, title: url, evidenceKind: "snippet" });
  const page = (url) => ({ ...snippet(url), evidenceKind: "page" });
  const primary = Array.from({ length: 12 }, (_, i) =>
    snippet("https://example.org/" + i),
  );
  const upgrade = page("https://example.org/0/#section");
  const gap = page("https://example.org/Gap?section=1");
  const selected = selectEvidence([primary, [gap, upgrade]], 3, [
    primary[0].url,
  ]);
  assert.deepEqual(selected.slice(0, 2), [upgrade, gap]);
  assert.equal(new Set(selected.map((hit) => readKey(hit.url))).size, 3);
  assert.notEqual(readKey(gap.url), readKey(gap.url.toLowerCase()));
  const hit = (url, provider, snippet) => ({
    url,
    provider,
    snippet,
    title: "school enrolment",
  });
  const a = hit(
    "https://example.org/paper",
    "Crossref",
    "primary trial report",
  );
  const b = hit("https://example.org/item", "tavily", "secondary record");
  const ranked = mergeHits(
    [
      { provider: "tavily", hits: [b, b, b, hit(a.url + "/", "tavily", "")] },
      { provider: "Crossref", hits: [a] },
    ],
    "school enrolment trial",
  );
  assert.deepEqual(ranked, [a, b]);
});

test("passage selection includes the final partial window", async () => {
  const { excerptFor } = await import("../lib/ai/research-evidence.ts");
  const text = "opening " + "middle ".repeat(2000) + "unique final observation";
  const excerpt = excerptFor(text, 600, "unique final observation");
  assert.match(excerpt, /^opening/);
  assert.match(excerpt, /unique final observation$/);
  assert.ok(excerpt.length <= 600);
});

test("research mode survives replay and previous public failures inform future turns", async () => {
  const { turnIsDeep, modeTrace, researchMemory } =
    await import("../lib/ai/research-evidence.ts");
  const old = { toolTraces: [] };
  assert.equal(turnIsDeep(old), false);
  assert.equal(turnIsDeep(old, { toolTraces: [modeTrace(true)] }), true);
  assert.equal(
    turnIsDeep(
      { toolTraces: [modeTrace(false)] },
      { toolTraces: [modeTrace(true)] },
    ),
    false,
  );
  const trace = (tool, query, status, count) => ({
    tool,
    query,
    provider: "test",
    status,
    count,
  });
  const memory = researchMemory([
    {
      toolTraces: [
        trace("search", "empty query", "completed", 0),
        trace("search", "other query", "error"),
        trace("search", "other query", "completed", 3),
        trace("gap", "unanswered public topic", "completed"),
        trace("read", "https://example.org/report", "completed", 1),
      ],
    },
  ]);
  assert.deepEqual(memory.dead, ["empty query"]);
  assert.deepEqual(memory.gaps, ["unanswered public topic"]);
  assert.deepEqual(memory.read, ["https://example.org/report"]);
  assert.equal(memory.topic, "other query");
  const latest = researchMemory([
    {
      toolTraces: [
        trace("gap_resolved", "earlier gap", "completed"),
        trace("public_topic", "main public question", "completed"),
      ],
    },
    { toolTraces: [trace("gap", "earlier gap", "completed")] },
  ]);
  assert.deepEqual(latest.gaps, []);
  assert.equal(latest.topic, "main public question");
});

test("both notebook uploads and the public PDF reader extract real page text", async () => {
  const { default: PDFDocument } = await import("pdfkit");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { readPdfPages } = await import("../lib/source-files.ts");
  const pdf = new PDFDocument();
  const data = [];
  const bytes = new Promise((resolve) => {
    pdf.on("data", (chunk) => data.push(chunk));
    pdf.on("end", () => resolve(Uint8Array.from(Buffer.concat(data))));
  });
  pdf.text("Library circulation");
  pdf.addPage().text("A total of 37 atlases were lent.");
  pdf.end();
  const task = getDocument({ data: await bytes, useSystemFonts: true });
  const text = await readPdfPages(task, AbortSignal.timeout(10000));
  assert.match(text, /Library circulation/);
  assert.match(text, /37 atlases/);
});
