import { db, workspaceSources } from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { putObject, removeObject } from "@/lib/storage";
const images = ["image/png", "image/jpeg", "image/webp", "image/gif"],
  audio = [
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/mp4",
    "audio/webm",
    "audio/ogg",
    "audio/flac",
    "audio/x-m4a",
  ];
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await ownedWorkspace(id)))
    return Response.json({ error: "Project not found." }, { status: 404 });
  const form = await req.formData(),
    file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024)
    return Response.json(
      { error: "Choose a nonempty file up to 20 MB." },
      { status: 400 },
    );
  const kind = images.includes(file.type)
    ? "image"
    : audio.includes(file.type)
      ? "audio"
      : /\.pdf$/i.test(file.name)
        ? "pdf"
        : /\.(csv|tsv)$/i.test(file.name)
          ? "csv"
          : /\.(txt|md|json)$/i.test(file.name)
            ? "note"
            : null;
  if (!kind)
    return Response.json(
      { error: "This file type is unsupported." },
      { status: 415 },
    );
  const content = String(form.get("content") || "").slice(0, 60000);
  const key =
    "workspaces/" +
    id +
    "/" +
    crypto.randomUUID() +
    "-" +
    file.name.replace(/[^\w.\-]+/g, "_").slice(0, 100);
  let stored: string | null = null;
  try {
    stored = await putObject(
      key,
      Buffer.from(await file.arrayBuffer()),
      file.type || "application/octet-stream",
    );
  } catch {
    if (!content)
      return Response.json(
        { error: "Original file storage is unavailable. Try again later." },
        { status: 503 },
      );
  }
  try {
    const [source] = await db
      .insert(workspaceSources)
      .values({
        workspaceId: id,
        title: file.name,
        sourceType: kind,
        provider: "upload",
        content,
        excerpt: content.slice(0, 500) || file.type,
        storageKey: stored,
        metadata: { mime: file.type, size: file.size, fileName: file.name },
      })
      .returning();
    return Response.json(
      {
        source,
        notice: stored
          ? null
          : "Text imported. Original file storage is unavailable.",
      },
      { status: 201 },
    );
  } catch {
    if (stored) await removeObject(stored).catch(() => {});
    return Response.json(
      { error: "Could not save the source. Try again." },
      { status: 503 },
    );
  }
}
