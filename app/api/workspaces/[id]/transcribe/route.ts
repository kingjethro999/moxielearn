import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaceNotes, workspaceSources } from "@/lib/db/schema";
import { ownedWorkspace } from "@/lib/workspaces";
import { and, eq } from "drizzle-orm";
import { readObject, storageEnabled } from "@/lib/storage";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };
const schema = z.object({ sourceId: z.string().uuid() });

/** Transcribe an uploaded audio source with Groq Whisper; saves a note. */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!storageEnabled())
    return NextResponse.json({ error: "Storage disabled" }, { status: 503 });
  if (!process.env.GROQ_API_KEY || !process.env.GROQ_TRANSCRIPTION_MODEL) {
    return NextResponse.json(
      { error: "Transcription model not configured" },
      { status: 503 },
    );
  }

  const { sourceId } = schema.parse(await req.json());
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

  try {
    const buf = await readObject(src.storageKey);
    const mime = (src.metadata as { mime?: string })?.mime ?? "audio/mpeg";
    const ext = mime.includes("wav")
      ? "wav"
      : mime.includes("ogg")
        ? "ogg"
        : mime.includes("mp4")
          ? "mp4"
          : "mp3";

    const { default: Groq } = await import("groq-sdk");
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const file = new File([new Uint8Array(buf)], `audio.${ext}`, {
      type: mime,
    });
    const tx = await groq.audio.transcriptions.create({
      file,
      model: process.env.GROQ_TRANSCRIPTION_MODEL,
      response_format: "text",
    });
    const transcript = typeof tx === "string" ? tx : JSON.stringify(tx);

    const [note] = await db
      .insert(workspaceNotes)
      .values({
        workspaceId: id,
        title: `Transcript — ${src.title}`,
        content: transcript,
        tags: ["transcript"],
      })
      .returning();

    await db
      .update(workspaceSources)
      .set({ content: transcript, excerpt: transcript.slice(0, 500) })
      .where(eq(workspaceSources.id, src.id));

    return NextResponse.json({
      transcript,
      note,
      model: process.env.GROQ_TRANSCRIPTION_MODEL,
    });
  } catch {
    return NextResponse.json(
      { error: "The audio could not be transcribed. Your source is saved." },
      { status: 502 },
    );
  }
}
