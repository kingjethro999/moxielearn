import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceNotes } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

type Params = { params: Promise<{ id: string; noteId: string }> };

const patchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  content: z.string().max(50000).optional(),
  tags: z.array(z.string().max(50)).max(10).optional(),
});

export async function PATCH(req: Request, { params }: Params) {
  const { id, noteId } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = patchSchema.parse(await req.json());
  const [row] = await db
    .update(workspaceNotes)
    .set({ ...body, updatedAt: new Date() })
    .where(
      and(eq(workspaceNotes.id, noteId), eq(workspaceNotes.workspaceId, id)),
    )
    .returning();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ note: row });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id, noteId } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db
    .delete(workspaceNotes)
    .where(
      and(eq(workspaceNotes.id, noteId), eq(workspaceNotes.workspaceId, id)),
    );
  return NextResponse.json({ ok: true });
}
