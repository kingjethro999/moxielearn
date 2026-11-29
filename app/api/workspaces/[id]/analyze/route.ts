import { and, eq } from "drizzle-orm";
import OpenAI from "openai";
import { db, workspaceSources } from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { readObject } from "@/lib/storage";
import { z } from "zod";

function savedAnalysis(source: typeof workspaceSources.$inferSelect) {
  return Response.json({
    analysis: source.content,
    model: source.metadata.analysisModel,
    provider: source.metadata.analysisProvider,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await ownedWorkspace(id)))
    return Response.json({ error: "Project not found." }, { status: 404 });
  const body = z
    .object({ sourceId: z.uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: "Choose an uploaded image." },
      { status: 400 },
    );
  const { sourceId } = body.data;
  const scope = and(
    eq(workspaceSources.id, sourceId),
    eq(workspaceSources.workspaceId, id),
  );
  const [source] = await db.select().from(workspaceSources).where(scope);
  if (!source?.storageKey || source.sourceType !== "image")
    return Response.json(
      { error: "Choose an uploaded image." },
      { status: 400 },
    );
  if (source.content.trim() && source.metadata.analysisModel)
    return savedAnalysis(source);
  const bytes = await readObject(source.storageKey).catch(() => null);
  if (!bytes)
    return Response.json(
      { error: "Could not read the original image." },
      { status: 502 },
    );
  const image =
    "data:" +
    String(source.metadata.mime || "image/png") +
    ";base64," +
    bytes.toString("base64");
  for (const p of [
    {
      name: "groq",
      url: "https://api.groq.com/openai/v1",
      model: process.env.GROQ_VISION_MODEL,
      key: process.env.GROQ_API_KEY,
    },
    {
      name: "nvidia",
      url: process.env.NVIDIA_BASE_URL,
      model: process.env.NVIDIA_VISION_MODEL,
      key: process.env.NVIDIA_API_KEY,
    },
  ]) {
    if (!p.model || !p.key || !p.url) continue;
    try {
      const client = new OpenAI({
        baseURL: p.url,
        apiKey: p.key,
        maxRetries: 0,
        timeout: 45000,
      });
      const r = await client.chat.completions.create(
        {
          model: p.model,
          max_tokens: 1300,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Describe the visual evidence for a student's notebook. Transcribe legible labels and mark uncertain details.",
                },
                { type: "image_url", image_url: { url: image } },
              ],
            },
          ],
        },
        { signal: req.signal },
      );
      const analysis = r.choices[0]?.message.content?.trim();
      if (!analysis) continue;
      const [updated] = await db
        .update(workspaceSources)
        .set({
          content: analysis,
          excerpt: analysis.slice(0, 500),
          metadata: {
            ...source.metadata,
            analysisModel: p.model,
            analysisProvider: p.name,
          },
        })
        .where(and(scope, eq(workspaceSources.content, source.content)))
        .returning();
      if (updated) return savedAnalysis(updated);
      const [winner] = await db.select().from(workspaceSources).where(scope);
      return winner
        ? savedAnalysis(winner)
        : Response.json({ error: "Source removed." }, { status: 404 });
    } catch {
      /* Try the next configured vision model. */
    }
  }
  return Response.json(
    {
      error:
        "The vision providers could not analyze this image. Your original is saved.",
    },
    { status: 502 },
  );
}
