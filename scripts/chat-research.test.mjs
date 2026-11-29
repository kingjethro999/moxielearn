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
