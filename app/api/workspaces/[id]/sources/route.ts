import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceSources, workspaces } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { extractPage, publicPage } from "@/lib/ai/tools";

import { removeObject } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const rows = await db
    .select()
    .from(workspaceSources)
    .where(eq(workspaceSources.workspaceId, id))
    .orderBy(desc(workspaceSources.createdAt));
  return NextResponse.json({ sources: rows });
}

const postSchema = z.object({
  url: z.string().url().optional(),
  title: z.string().max(300).optional(),
  content: z.string().max(20000).optional(),
  sourceType: z
    .enum(["web", "docs", "pdf", "csv", "image", "audio", "dataset", "note"])
    .default("web"),
});

/** Add a source. If `url` is given, fetch and extract its content for real. */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = postSchema.parse(await req.json());

  let title = body.title ?? "";
  let content = body.content ?? "";
  let provider = "manual";
  let url = body.url;
  let metadata = {};

  if (body.url) {
    try {
      const page = await extractPage(body.url);
      title = title || page.title;
      content = page.content;
      provider = page.provider;
      url = publicPage(body.url) ?? undefined;
      metadata = {
        evidenceKind: page.document ? "document" : "page",
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return NextResponse.json(
        { error: `Could not extract page: ${(err as Error).message}` },
        { status: 502 },
      );
    }
  }

  if (!title || !content) {
    return NextResponse.json(
      { error: "title and content are required" },
      { status: 400 },
    );
  }

  const [row] = await db
    .insert(workspaceSources)
    .values({
      workspaceId: id,
      title,
      url: url ?? null,
      sourceType: body.sourceType,
      metadata,
      provider,
      content,
      excerpt: content.slice(0, 500),
    })
    .returning();
  return NextResponse.json({ source: row }, { status: 201 });
}

export async function DELETE(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { searchParams } = new URL(req.url);
  const sourceId = searchParams.get("sourceId");
  if (!sourceId)
    return NextResponse.json({ error: "sourceId required" }, { status: 400 });
  const [source] = await db
    .select()
    .from(workspaceSources)
    .where(
      and(
        eq(workspaceSources.id, sourceId),
        eq(workspaceSources.workspaceId, id),
      ),
    );
  if (source?.storageKey) {
    try {
      await removeObject(source.storageKey);
    } catch {
      return Response.json(
        { error: "File storage could not remove this source. Please retry." },
        { status: 503 },
      );
    }
  }
  const catalogFile = source?.metadata.catalogFile;
  const ref =
    typeof catalogFile === "string" ? catalogFile : "source:" + sourceId;
  await db.batch([
    db
      .delete(workspaceSources)
      .where(
        and(
          eq(workspaceSources.id, sourceId),
          eq(workspaceSources.workspaceId, id),
        ),
      ),
    db
      .update(workspaces)
      .set({ activeDataset: null, updatedAt: new Date() })
      .where(and(eq(workspaces.id, id), eq(workspaces.activeDataset, ref))),
  ]);
  return NextResponse.json({ ok: true });
}
