import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { ownedWorkspace, publicWorkspace } from "@/lib/workspaces";
import { eq } from "drizzle-orm";
import { completeMoxie } from "@/lib/ai/router";
import { outlineSchema, readJson } from "@/lib/generated";
import { datasetEvidence } from "@/lib/ai/context";

type Params = { params: Promise<{ id: string }> };

/**
 * Generate (or regenerate) the project outline: overview, research questions,
 * methodology, milestones, keywords — saved on the workspace.
 */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const prompt = `You are Moxie, an academic research planner. A student created a workspace and needs help turning a rough idea into an actionable research project.

Workspace title: ${ws.title}
Category: ${ws.category}
Topic: ${ws.topic || "(not specified)"}
Description / initial idea: ${ws.description || "(not specified)"}

Attached dataset evidence: ${await datasetEvidence(ws.activeDataset, [ws.title, ws.description, ws.topic].join("\n"), ws.id)}

Respond with ONLY a JSON object (no markdown fences) with this exact shape:
{
  "overview": "2-3 sentence framing of the project",
  "researchQuestions": ["question 1", "question 2", "question 3"],
  "methodology": ["step 1", "step 2", "step 3"],
  "milestones": [{"id": "m1", "title": "...", "detail": "...", "done": false}],
  "keywords": ["kw1", "kw2", "kw3"]
}
Keep milestones to 4-6 items ordered by dependency. Make questions specific and answerable.`;

  try {
    const { text, provider, model } = await completeMoxie(
      [{ role: "user", content: prompt }],
      { maxTokens: 3200, validate: (t) => outlineSchema.parse(readJson(t)) },
    );
    const parsed = outlineSchema.parse(readJson(text));
    const [row] = await db
      .update(workspaces)
      .set({ outline: parsed, updatedAt: new Date() })
      .where(eq(workspaces.id, id))
      .returning();
    return NextResponse.json({
      workspace: publicWorkspace(row),
      provider,
      model,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Ideation failed: ${(err as Error).message}` },
      { status: 502 },
    );
  }
}
