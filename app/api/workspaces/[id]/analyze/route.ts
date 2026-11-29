import { and, eq } from "drizzle-orm";
import OpenAI from "openai";
import { db, workspaceSources } from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { readObject } from "@/lib/storage";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await ownedWorkspace(id)))
    return Response.json({ error: "Project not found." }, { status: 404 });
  const { sourceId } = await req.json();
  const [source] = await db
    .select()
    .from(workspaceSources)
    .where(
      and(
        eq(workspaceSources.id, sourceId),
        eq(workspaceSources.workspaceId, id),
      ),
    );
  if (!source?.storageKey || source.sourceType !== "image")
    return Response.json(
      { error: "Choose an uploaded image." },
      { status: 400 },
    );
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
      const r = await client.chat.completions.create({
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
      });
      const analysis = r.choices[0]?.message.content?.trim();
      if (!analysis) continue;
      await db
        .update(workspaceSources)
        .set({
          content: analysis,
          excerpt: analysis.slice(0, 500),
          metadata: { ...source.metadata, analysisModel: p.model },
        })
        .where(eq(workspaceSources.id, source.id));
      return Response.json({ analysis, provider: p.name, model: p.model });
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
