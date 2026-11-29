import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { studyArtifacts } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { completeMoxie } from "@/lib/ai/router";
import { gatherStudyContext } from "@/lib/ai/context";
import type { StudyPayload } from "@/lib/db/schema";

import { studySchemas, readJson } from "@/lib/generated";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const rows = await db
    .select()
    .from(studyArtifacts)
    .where(eq(studyArtifacts.workspaceId, id))
    .orderBy(desc(studyArtifacts.createdAt));
  return NextResponse.json({ artifacts: rows });
}

const postSchema = z.object({
  kind: z.enum(["flashcards", "quiz", "guide"]),
  title: z.string().max(200).optional(),
});

const PROMPTS: Record<string, string> = {
  flashcards: `Create study flashcards from the material. Respond with ONLY JSON:
{"cards":[{"id":"c1","front":"question or term","back":"answer or definition","sourceRef":"optional source title"}]}
Generate 8-14 cards covering the most important concepts.`,
  quiz: `Create a practice quiz. Respond with ONLY JSON:
{"questions":[{"id":"q1","question":"...","options":["a","b","c","d"],"correctIndex":0,"explanation":"why","sourceRef":"optional"}]}
Generate 6-10 multiple-choice questions with 4 options each.`,
  guide: `Create a structured study guide. Respond with ONLY JSON:
{"summary":"...","keyConcepts":[{"term":"...","definition":"..."}],"sections":[{"heading":"...","bullets":["..."]}],"practicePrompts":["..."]}
Cover the material thoroughly but concisely.`,
};

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { kind, title } = postSchema.parse(await req.json());
  const context = await gatherStudyContext(id);
  if (!context.trim()) {
    return NextResponse.json(
      {
        error:
          "This workspace has no notes, sources, or conversation yet — add material first.",
      },
      { status: 400 },
    );
  }

  const prompt = `You are Moxie generating study material for the workspace "${ws.title}". Base everything ONLY on the material below — do not invent facts beyond it.

MATERIAL:
${context}

${PROMPTS[kind]}`;

  try {
    const { text, provider, model } = await completeMoxie(
      [{ role: "user", content: prompt }],
      {
        maxTokens: 6000,
        prefer: "gemini",
        validate: (t) => studySchemas[kind].parse(readJson(t)),
      },
    );
    const values = readJson(text);
    const artifactTitle =
      title ??
      (kind === "quiz"
        ? "Practice quiz"
        : kind === "guide"
          ? "Study guide"
          : "Flashcards") +
        " · " +
        ws.title;
    const normalized: StudyPayload =
      kind === "guide"
        ? { kind, guide: studySchemas.guide.parse(values) }
        : kind === "quiz"
          ? { kind, ...studySchemas.quiz.parse(values) }
          : { kind, ...studySchemas.flashcards.parse(values) };
    const [row] = await db
      .insert(studyArtifacts)
      .values({
        workspaceId: id,
        kind,
        title: artifactTitle,
        payload: normalized,
      })
      .returning();

    return NextResponse.json(
      { artifact: row, provider, model },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Generation failed: ${(err as Error).message}` },
      { status: 502 },
    );
  }
}
