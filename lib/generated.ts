import { z } from "zod";
const str = z.string().trim().min(1);
export const outlineSchema = z.object({
  overview: str,
  researchQuestions: z.array(str).min(1),
  methodology: z.array(str).min(1),
  milestones: z
    .array(
      z.object({ id: str, title: str, detail: z.string(), done: z.boolean() }),
    )
    .min(1),
  keywords: z.array(str),
});
const card = z.object({
  id: str,
  front: str,
  back: str,
  sourceRef: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
});
const question = z.object({
  id: str,
  question: str,
  options: z.array(str).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: str,
  sourceRef: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
});
export const studySchemas = {
  flashcards: z.object({ cards: z.array(card).min(1) }),
  quiz: z.object({ questions: z.array(question).min(1) }),
  guide: z.object({
    summary: str,
    keyConcepts: z.array(z.object({ term: str, definition: str })),
    sections: z.array(z.object({ heading: str, bullets: z.array(str) })),
    practicePrompts: z.array(str),
  }),
};
export function readJson(text: string): unknown {
  const begin = text.indexOf("{"),
    end = text.lastIndexOf("}");
  if (begin < 0 || end < begin)
    throw Error("The provider returned an incomplete draft.");
  return JSON.parse(text.slice(begin, end + 1));
}
