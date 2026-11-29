import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { ownedWorkspace, publicWorkspace } from "@/lib/workspaces";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { outlineSchema } from "@/lib/generated";
import { collectionFor } from "@/lib/collections";
import { workspaceSources } from "@/lib/db";
import { removeObject } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ workspace: publicWorkspace(ws) });
}

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.string().max(80).optional(),
  topic: z.string().max(500).optional(),
  description: z.string().max(4000).optional(),
  activeDataset: z
    .string()
    .refine((v) => Boolean(collectionFor(v)))
    .nullable()
    .optional(),
  outline: outlineSchema.optional(),
});

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success)
    return Response.json(
      { error: "Check the project fields." },
      { status: 400 },
    );
  const body = parsed.data;
  const [row] = await db
    .update(workspaces)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(workspaces.id, id))
    .returning();
  return NextResponse.json({ workspace: publicWorkspace(row) });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const files = await db
    .select({ key: workspaceSources.storageKey })
    .from(workspaceSources)
    .where(eq(workspaceSources.workspaceId, id));
  try {
    await Promise.all(
      files.map((f) => (f.key ? removeObject(f.key) : Promise.resolve())),
    );
  } catch {
    return Response.json(
      { error: "File storage could not finish removal. Please retry." },
      { status: 503 },
    );
  }
  await db.delete(workspaces).where(eq(workspaces.id, id));
  return NextResponse.json({ ok: true });
}
