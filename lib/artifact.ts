import type { StudyArtifact } from "./types";
export function artifactText(a: Pick<StudyArtifact, "title" | "payload">) {
  const p = a.payload,
    lines = ["# " + a.title, ""];
  if (p.kind === "flashcards")
    for (const c of p.cards) lines.push("## " + c.front, c.back, "");
  if (p.kind === "quiz")
    for (const q of p.questions)
      lines.push(
        "## " + q.question,
        ...q.options.map(
          (o, i) => (i === q.correctIndex ? "- [x] " : "- [ ] ") + o,
        ),
        q.explanation,
        "",
      );
  if (p.kind === "guide")
    lines.push(
      p.guide.summary,
      "",
      ...p.guide.keyConcepts.map((c) => "- **" + c.term + "** " + c.definition),
      ...p.guide.sections.flatMap((s) => [
        "",
        "## " + s.heading,
        ...s.bullets.map((b) => "- " + b),
      ]),
      "",
      "## Practice questions",
      ...p.guide.practicePrompts.map((x) => "- " + x),
    );
  return lines.join("\n");
}
