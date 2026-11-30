import { createHash } from "node:crypto";
import { and, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  publicDatasetSnapshots,
  workspaceSources,
  workspaces,
} from "@/lib/db";
import { collectionFor } from "@/lib/collections";
import { datasetLink, readDatasetLink } from "@/lib/dataset-links";
import { ownedWorkspace, publicWorkspace } from "@/lib/workspaces";

type Params = { params: Promise<{ id: string }> };
const missing = () =>
  Response.json({ error: "Dataset or project not found." }, { status: 404 });
const sourceInProject = (workspaceId: string, sourceId: string) =>
  and(
    eq(workspaceSources.workspaceId, workspaceId),
    eq(workspaceSources.id, sourceId),
    inArray(workspaceSources.sourceType, ["csv", "dataset"]),
  );

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) return missing();
  const sourceId = new URL(req.url).searchParams.get("sourceId");
  if (sourceId !== null) {
    if (!z.uuid().safeParse(sourceId).success) return missing();
    const [source] = await db
      .select()
      .from(workspaceSources)
      .where(sourceInProject(id, sourceId));
    return source ? Response.json({ source }) : missing();
  }
  const [saved, available] = await Promise.all([
    db
      .select({
        id: workspaceSources.id,
        title: workspaceSources.title,
        provider: workspaceSources.provider,
        sourceType: workspaceSources.sourceType,
        file: sql<
          string | null
        >`${workspaceSources.metadata} ->> 'catalogFile'`,
      })
      .from(workspaceSources)
      .where(
        and(
          eq(workspaceSources.workspaceId, id),
          inArray(workspaceSources.sourceType, ["csv", "dataset"]),
        ),
      )
      .orderBy(desc(workspaceSources.createdAt)),
    db
      .select({ file: publicDatasetSnapshots.file })
      .from(publicDatasetSnapshots),
  ]);
  return Response.json({
    saved,
    available: available
      .map((d) => d.file)
      .filter((file) => collectionFor(file)),
  });
}

const inputSchema = z.union([
  z.object({ file: z.string().max(180) }).strict(),
  z.object({ url: z.string().max(2048) }).strict(),
  z.object({ sourceId: z.uuid() }).strict(),
  z.object({ clear: z.literal(true) }).strict(),
]);

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const workspace = await ownedWorkspace(id);
  if (!workspace) return missing();
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Choose a dataset or paste its publisher link." },
      { status: 400 },
    );
  const input = parsed.data;
  const owned = and(
    eq(workspaces.id, id),
    eq(workspaces.ownerId, workspace.ownerId),
  );
  if ("clear" in input || "sourceId" in input) {
    let ref: string | null = null;
    let condition = owned;
    if ("sourceId" in input) {
      const where = sourceInProject(id, input.sourceId);
      const [source] = await db
        .select({ metadata: workspaceSources.metadata })
        .from(workspaceSources)
        .where(where);
      if (!source) return missing();
      const file = source.metadata.catalogFile;
      ref =
        typeof file === "string" && collectionFor(file)
          ? file
          : "source:" + input.sourceId;
      condition = and(
        owned,
        exists(
          db
            .select({ id: workspaceSources.id })
            .from(workspaceSources)
            .where(where),
        ),
      );
    }
    const [row] = await db
      .update(workspaces)
      .set({ activeDataset: ref, updatedAt: new Date() })
      .where(condition)
      .returning();
    return row ? Response.json({ workspace: publicWorkspace(row) }) : missing();
  }
  let values: Pick<
    typeof workspaceSources.$inferSelect,
    "title" | "url" | "provider" | "content" | "metadata"
  >;
  let reference: string;
  let notice: string | null = null;
  if ("file" in input) {
    const item = collectionFor(input.file);
    if (!item) return missing();
    const [snapshot] = await db
      .select({ profile: publicDatasetSnapshots.profile })
      .from(publicDatasetSnapshots)
      .where(eq(publicDatasetSnapshots.file, item.file));
    if (!snapshot) return missing();
    const p = snapshot.profile;
    reference = item.file;
    values = {
      title: p.title,
      url: p.sourceUrl,
      provider: p.publisher,
      content:
        p.definition +
        "\n\n" +
        p.observationCount +
        (p.format === "table"
          ? " rows · " + p.coverage + ". Columns: " + p.columns.join(", ") + "."
          : " observations, " +
            p.firstYear +
            "-" +
            p.lastYear +
            ". Unit: " +
            p.unit +
            "."),
      metadata: { catalogFile: item.file },
    };
  } else {
    const link = datasetLink(input.url);
    if (!link)
      return Response.json(
        { error: "Use an HTTPS dataset page from Kaggle or Hugging Face." },
        { status: 400 },
      );
    const details = await readDatasetLink(link);
    reference = link.url;
    values = { ...details, url: link.url, provider: link.provider };
    if (details.metadata.access === "link")
      notice = "Link saved. The publisher’s metadata is currently unavailable.";
  }
  // Scope the stable UUID to the project so repeats and concurrent adds share one source.
  const hash = createHash("sha256")
    .update(id + "\n" + reference)
    .digest("hex");
  const sourceId = [
    hash.slice(0, 8),
    hash.slice(8, 12),
    "8" + hash.slice(13, 16),
    "a" + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join("-");
  const activeDataset = "file" in input ? input.file : "source:" + sourceId;
  const write = db
    .insert(workspaceSources)
    .values({
      ...values,
      id: sourceId,
      workspaceId: id,
      sourceType: "dataset",
      excerpt: values.content.slice(0, 500),
    })
    .onConflictDoUpdate({
      target: workspaceSources.id,
      set: { ...values, excerpt: values.content.slice(0, 500) },
      setWhere: and(
        eq(workspaceSources.workspaceId, id),
        eq(workspaceSources.provider, values.provider),
        sql`${workspaceSources.metadata} ->> 'access' = 'link'`,
        sql`${values.metadata?.access === "metadata"}`,
      ),
    });
  const [, updated] = await db.batch([
    write,
    db
      .update(workspaces)
      .set({ activeDataset, updatedAt: new Date() })
      .where(
        and(
          owned,
          exists(
            db
              .select({ id: workspaceSources.id })
              .from(workspaceSources)
              .where(sourceInProject(id, sourceId)),
          ),
        ),
      )
      .returning(),
  ]);
  if (!updated[0]) return missing();
  return Response.json({
    workspace: publicWorkspace(updated[0]),
    sourceId,
    notice,
  });
}
