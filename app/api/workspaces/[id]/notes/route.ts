import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceNotes } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { observationNote, observationSchema } from "@/lib/datasets";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const rows = await db
    .select()
    .from(workspaceNotes)
    .where(eq(workspaceNotes.workspaceId, id))
    .orderBy(desc(workspaceNotes.updatedAt));
  return NextResponse.json({ notes: rows });
}

const manualNote = z.object({
  title: z.string().min(1).max(300),
  content: z.string().max(50000).default(""),
  tags: z.array(z.string().max(50)).max(10).default([]),
});
const postSchema = z.union([
  z.object({ observation: observationSchema }),
  manualNote,
]);

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const input = postSchema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { error: "Enter a note title or select a reported observation." },
      { status: 400 },
    );
  const body =
    "observation" in input.data
      ? await observationNote(input.data.observation)
      : input.data;
  if (!body)
    return NextResponse.json(
      { error: "This observation is missing from the source CSV." },
      { status: 400 },
    );
  const [row] = await db
    .insert(workspaceNotes)
    .values({ workspaceId: id, ...body })
    .returning();
  return NextResponse.json({ note: row }, { status: 201 });
}
