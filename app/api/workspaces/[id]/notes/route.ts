import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceNotes } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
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

const postSchema = z.object({
  title: z.string().min(1).max(300),
  content: z.string().max(50000).default(""),
  tags: z.array(z.string().max(50)).max(10).default([]),
});

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = postSchema.parse(await req.json());
  const [row] = await db
    .insert(workspaceNotes)
    .values({ workspaceId: id, ...body })
    .returning();
  return NextResponse.json({ note: row }, { status: 201 });
}
