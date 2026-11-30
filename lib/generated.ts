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
export const queryPlanSchema = z.object({
  queries: z.array(z.string().trim().min(4).max(240)).min(1).max(4),
});
export const sufficiencySchema = z.object({
  sufficient: z.boolean(),
  query: z
    .string()
    .trim()
    .max(240)
    .nullish()
    .transform((v) => v ?? undefined),
  missing: z
    .string()
    .trim()
    .max(400)
    .nullish()
    .transform((v) => v ?? undefined),
});
export const draftReviewSchema = z.object({
  notes: z.array(z.string().trim().min(4).max(300)).max(6),
});
export const deepPlanSchema = z.object({
  steps: z
    .array(
      z.object({
        question: z.string().trim().min(4).max(300),
        query: z.string().trim().min(4).max(240),
      }),
    )
    .min(1)
    .max(4),
});
export function readJson(text: string): unknown {
  const begin = text.indexOf("{"),
    end = text.lastIndexOf("}");
  if (begin < 0 || end < begin)
    throw Error("The provider returned an incomplete draft.");
  return JSON.parse(text.slice(begin, end + 1));
}

export const actionSchema = z.object({
  action: z.number().int().nonnegative(),
});
