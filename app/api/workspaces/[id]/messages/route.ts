import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  workspaceMessages,
  workspaceSources,
  workspaces,
  type ToolTrace,
} from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { streamMoxieReply } from "@/lib/ai/router";
import { buildContextMessages } from "@/lib/ai/context";
import { context7Docs, runResearch } from "@/lib/ai/tools";
type Params = { params: Promise<{ id: string }> };
const missing = () =>
  Response.json({ error: "Project not found." }, { status: 404 });
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) return missing();
  return Response.json({
    messages: await db
      .select()
      .from(workspaceMessages)
      .where(eq(workspaceMessages.workspaceId, id))
      .orderBy(asc(workspaceMessages.createdAt)),
  });
}
const input = z.object({
  content: z.string().trim().min(1).max(8000),
  research: z.boolean().default(false),
});
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) return missing();
  const parsed = input.safeParse(await req.json());
  if (!parsed.success)
    return Response.json(
      { error: "Write a question of 1 to 8,000 characters." },
      { status: 400 },
    );
  const { content, research } = parsed.data;
  const [user] = await db
    .insert(workspaceMessages)
    .values({ workspaceId: id, role: "user", content })
    .returning();
  const encoder = new TextEncoder();
  let connected = true;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      connected = false;
    },
    async start(controller) {
      function send(event: unknown) {
        if (connected)
          controller.enqueue(
            encoder.encode("data: " + JSON.stringify(event) + "\n\n"),
          );
      }
      try {
        send({ type: "user_message", message: user });
        const fresh: string[] = [],
          traces: ToolTrace[] = [];
        if (research) {
          send({ type: "status", message: "Searching for evidence…" });
          const bundle = await runResearch(content);
          traces.push(...bundle.traces);
          const library = content.match(
            /\b(React|Next\.js|Python|PostgreSQL|TypeScript|Tailwind|Drizzle|Prisma|pandas|NumPy)\b/i,
          )?.[1];
          if (library) {
            const docs = await context7Docs(library, content);
            if (docs) {
              bundle.results.push(docs);
              traces.push({
                tool: "docs",
                provider: "context7",
                query: library,
                status: "completed",
                count: 1,
              });
            }
          }
          if (bundle.results.length) {
            const rows = await db
              .insert(workspaceSources)
              .values(
                bundle.results.map((hit) => ({
                  workspaceId: id,
                  title: hit.title,
                  url: hit.url,
                  content: hit.snippet,
                  excerpt: hit.snippet.slice(0, 500),
                  sourceType: hit.provider === "context7" ? "docs" : "web",
                  provider: hit.provider,
                })),
              )
              .returning({ id: workspaceSources.id });
            fresh.push(...rows.map((row) => row.id));
          }
        }
        const researchStatus = research
          ? fresh.length
            ? fresh.length + " sources retrieved this turn."
            : "No live results available for this request."
          : "Web research was off.";
        send({
          type: "status",
          message:
            research && !fresh.length
              ? "No live results. Reading your notebook…"
              : "Reading your notebook…",
        });
        const { messages, citations } = await buildContextMessages(
          id,
          content,
          user.id,
          fresh,
          researchStatus,
        );
        let text = "",
          provider = "",
          model = "";
        for await (const event of streamMoxieReply(messages)) {
          if (event.type === "error") {
            send(event);
            return;
          }
          if (event.type === "delta") {
            text += event.text;
            send(event);
          } else {
            provider = event.meta.provider;
            model = event.meta.model;
          }
        }
        const [reply] = await db
          .insert(workspaceMessages)
          .values({
            workspaceId: id,
            role: "assistant",
            content: text,
            provider,
            modelUsed: model,
            citations,
            toolTraces: traces,
          })
          .returning();
        await db
          .update(workspaces)
          .set({ updatedAt: new Date() })
          .where(eq(workspaces.id, id));
        send({ type: "done", message: reply });
      } catch {
        send({
          type: "error",
          message: "The reply could not be completed. Your question is saved.",
        });
      } finally {
        if (connected) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
