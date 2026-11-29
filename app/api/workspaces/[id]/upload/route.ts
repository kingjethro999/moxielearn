import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, workspaceSources } from "@/lib/db";
import {
  MAX_SOURCE_TEXT,
  sourceFileError,
  sourceFileFormat,
} from "@/lib/source-files";
import { ownedWorkspace } from "@/lib/workspaces";
import { summarizeTable } from "@/lib/tabular-file";
import { putObject, removeObject } from "@/lib/storage";

type Source = typeof workspaceSources.$inferSelect;

function saved(source: Source, status = 200) {
  return Response.json(
    {
      source,
      notice: source.storageKey
        ? null
        : "Text imported. Original file storage is unavailable.",
    },
    { status },
  );
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await ownedWorkspace(id)))
    return Response.json({ error: "Project not found." }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File))
    return Response.json(
      { error: "Choose a file to upload." },
      { status: 400 },
    );
  const format = sourceFileFormat(file);
  const problem = sourceFileError(file);
  if (problem || !format)
    return Response.json(
      { error: problem || "Unsupported file type." },
      { status: format ? 400 : 415 },
    );
  const token = z.uuid().safeParse(form.get("uploadId") ?? crypto.randomUUID());
  if (!token.success)
    return Response.json(
      { error: "Invalid upload reference." },
      { status: 400 },
    );
  const sourceId = token.data;
  const fileName = file.name;
  const bytes = Buffer.from(await file.arrayBuffer());
  const digest = createHash("sha256").update(bytes).digest("hex");
  const conflict = () =>
    Response.json(
      { error: "This upload reference belongs to another file." },
      { status: 409 },
    );
  const unavailable = () =>
    Response.json(
      { error: "Could not save the source. Retry the upload." },
      { status: 503 },
    );
  async function existing() {
    const [row] = await db
      .select()
      .from(workspaceSources)
      .where(
        and(
          eq(workspaceSources.id, sourceId),
          eq(workspaceSources.workspaceId, id),
        ),
      );
    return row ?? null;
  }
  function replay(row: Source) {
    return row.provider === "upload" &&
      row.title === fileName &&
      row.metadata.sha256 === digest
      ? saved(row)
      : conflict();
  }

  if (form.has("uploadId")) {
    const previous = await existing().catch(() => undefined);
    if (previous === undefined) return unavailable();
    if (previous) return replay(previous);
  }

  let table: ReturnType<typeof summarizeTable> | undefined;
  if (format.kind === "csv") {
    try {
      table = summarizeTable(
        bytes.toString("utf8"),
        format.mime === "text/tab-separated-values",
      );
    } catch {
      return Response.json(
        {
          error:
            "Choose a CSV or TSV with a header and at least one well-formed data row.",
        },
        { status: 400 },
      );
    }
  }
  const extracted = form.get("content");
  const text = typeof extracted === "string" ? extracted : "";
  const content =
    table?.content ??
    (format.kind === "image" || format.kind === "audio"
      ? ""
      : (text || (format.kind === "note" ? bytes.toString("utf8") : "")).slice(
          0,
          MAX_SOURCE_TEXT,
        ));
  // Concurrent attempts own different objects. Only the winning row keeps its object.
  const key =
    "workspaces/" +
    id +
    "/" +
    crypto.randomUUID() +
    "-" +
    file.name.replace(/[^\w.\-]+/g, "_").slice(0, 100);
  let stored: string | null = null;
  try {
    stored = await putObject(key, bytes, format.mime);
  } catch {
    if (!content.trim())
      return Response.json(
        { error: "Original file storage is unavailable. Try again later." },
        { status: 503 },
      );
  }

  let writeFailed = false;
  try {
    const [inserted] = await db
      .insert(workspaceSources)
      .values({
        id: sourceId,
        workspaceId: id,
        title: file.name,
        sourceType: format.kind,
        provider: "upload",
        content,
        excerpt: content.slice(0, 500) || format.mime,
        storageKey: stored,
        metadata: {
          mime: format.mime,
          size: file.size,
          fileName: file.name,
          sha256: digest,
          ...(table ? { table: table.preview } : {}),
        },
      })
      .onConflictDoNothing({ target: workspaceSources.id })
      .returning();
    if (inserted) return saved(inserted, 201);
  } catch {
    writeFailed = true;
  }
  // A connection can drop after COMMIT. Confirm which object is referenced before cleanup.
  const previous = await existing().catch(() => undefined);
  if (previous === undefined) return unavailable();
  if (stored && stored !== previous?.storageKey)
    await removeObject(stored).catch(() => {});
  if (previous) return replay(previous);
  return writeFailed ? unavailable() : conflict();
}
