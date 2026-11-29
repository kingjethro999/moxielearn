import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceNotes, workspaceSources } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { and, eq, sql } from "drizzle-orm";
import { readObject, storageEnabled } from "@/lib/storage";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };
const schema = z.object({ sourceId: z.string().uuid() });

async function savedTranscript(source: typeof workspaceSources.$inferSelect) {
  const noteId = source.metadata.transcriptNoteId;
  // Older transcripts predate the saved note reference.
  const [note] = await db
    .select()
    .from(workspaceNotes)
    .where(
      and(
        eq(workspaceNotes.workspaceId, source.workspaceId),
        typeof noteId === "string"
          ? eq(workspaceNotes.id, noteId)
          : and(
              eq(workspaceNotes.title, "Transcript — " + source.title),
              eq(workspaceNotes.content, source.content),
            ),
      ),
    )
    .limit(1);
  return NextResponse.json({
    transcript: source.content,
    note: note ?? null,
    model: source.metadata.transcriptionModel,
  });
}

/** Transcribe an uploaded audio source with Groq Whisper; saves a note. */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return NextResponse.json(
      { error: "Choose an uploaded audio file." },
      { status: 400 },
    );
  const { sourceId } = body.data;
  const [src] = await db
    .select()
    .from(workspaceSources)
    .where(
      and(
        eq(workspaceSources.id, sourceId),
        eq(workspaceSources.workspaceId, id),
      ),
    );
  if (!src?.storageKey || src.sourceType !== "audio") {
    return NextResponse.json(
      { error: "Source is not uploaded audio" },
      { status: 400 },
    );
  }
  if (src.content.trim()) return savedTranscript(src);
  if (!storageEnabled())
    return NextResponse.json(
      { error: "File storage is unavailable." },
      { status: 503 },
    );
  const model = process.env.GROQ_TRANSCRIPTION_MODEL;
  if (!process.env.GROQ_API_KEY || !model)
    return NextResponse.json(
      { error: "Audio transcription is unavailable. Your file is saved." },
      { status: 503 },
    );

  try {
    const buf = await readObject(src.storageKey);
    const mime = (src.metadata as { mime?: string })?.mime ?? "audio/mpeg";
    const extensions: Record<string, string> = {
      "audio/wav": "wav",
      "audio/x-wav": "wav",
      "audio/ogg": "ogg",
      "audio/mp4": "m4a",
      "audio/x-m4a": "m4a",
      "audio/webm": "webm",
      "audio/flac": "flac",
    };

    const { default: Groq } = await import("groq-sdk");
    const groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
      maxRetries: 0,
      timeout: 60_000,
    });
    const file = new File(
      [new Uint8Array(buf)],
      "audio." + (extensions[mime] || "mp3"),
      {
        type: mime,
      },
    );
    const tx = await groq.audio.transcriptions.create(
      {
        file,
        model,
        response_format: "text",
      },
      { signal: req.signal },
    );
    const transcript = (typeof tx === "string" ? tx : tx.text).trim();
    if (!transcript) throw Error("Empty transcript");
    const noteId = crypto.randomUUID();
    const metadata = JSON.stringify({
      transcriptionModel: model,
      transcriptNoteId: noteId,
    });
    // Create the note only for the request that first saved a transcript. Both writes commit together.
    await db.execute(sql`
      WITH transcribed AS (
        UPDATE ${workspaceSources}
        SET content = ${transcript}, excerpt = ${transcript.slice(0, 500)}, metadata = metadata || ${metadata}::jsonb
        WHERE id = ${src.id} AND workspace_id = ${id} AND content = ${src.content}
        RETURNING workspace_id, title, content
      )
      INSERT INTO ${workspaceNotes} (id, workspace_id, title, content, tags)
      SELECT ${noteId}::uuid, workspace_id, 'Transcript — ' || title, content, '["transcript"]'::jsonb
      FROM transcribed
    `);
    const [updated] = await db
      .select()
      .from(workspaceSources)
      .where(
        and(
          eq(workspaceSources.id, src.id),
          eq(workspaceSources.workspaceId, id),
        ),
      );
    if (!updated)
      return NextResponse.json({ error: "Source removed." }, { status: 404 });
    return savedTranscript(updated);
  } catch {
    return NextResponse.json(
      { error: "The audio could not be transcribed. Your source is saved." },
      { status: 502 },
    );
  }
}
