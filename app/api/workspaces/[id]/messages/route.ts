import { after } from "next/server";
import { metric } from "@vercel/functions";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  workspaceMessages,
  workspaceSources,
  workspaces,
  type ActivityStep,
  type AttachmentRef,
  type CitationRef,
  type ToolTrace,
} from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { recordModel, workspaceResearch } from "@/lib/ai/workspace-research";
import { modeTrace, turnIsDeep } from "@/lib/ai/research-evidence";
import { citedAnswer } from "@/lib/ai/assistant-output";
import { streamMoxieReply } from "@/lib/ai/router";
import { buildContextMessages, type EvidenceSource } from "@/lib/ai/context";
import { reviewedMessages } from "@/lib/ai/research-agent";
import { startActivity, type ResearchSource } from "@/lib/ai/tools";

export const maxDuration = 240;
type Params = { params: Promise<{ id: string }> };
type Message = typeof workspaceMessages.$inferSelect;
const missing = () =>
  Response.json({ error: "Project not found." }, { status: 404 });
const input = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Write a question.")
    .max(8000, "Use up to 8,000 characters.")
    .refine(
      (text) => !text.includes("\u0000"),
      "Remove the null character from your question.",
    ),
  attachmentIds: z
    .array(z.uuid().transform((id) => id.toLowerCase()))
    .max(10, "Attach up to 10 files per message.")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Each file can only be attached once.",
    )
    .default([]),
  requestId: z
    .uuid()
    .transform((id) => id.toLowerCase())
    .optional(),
  deep: z.boolean().optional(),
});

function isExpired(row: Message) {
  return (
    row.runStatus === "running" &&
    row.runExpiresAt &&
    row.runExpiresAt.getTime() <= Date.now()
  );
}
function interrupted(row: Message) {
  if (!isExpired(row)) return row;
  const finishedAt = row.runExpiresAt!.toISOString();
  const detail =
    "The server stopped before the reply finished. You can retry this turn.";
  const activity = row.activity.map((step): ActivityStep =>
    step.status === "running"
      ? { ...step, status: "error", finishedAt, detail }
      : step,
  );
  if (
    !activity.some(
      (step) => step.finishedAt === finishedAt && step.status === "error",
    )
  ) {
    activity.push({
      id: "interrupted",
      stage: "generate",
      label: "Reply interrupted",
      status: "error",
      startedAt: finishedAt,
      finishedAt,
      detail,
    });
  }
  return { ...row, runStatus: "failed" as const, activity };
}

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  if (!(await ownedWorkspace(id))) return missing();
  const turn = new URL(req.url).searchParams.get("requestId");
  if (turn && !z.uuid().safeParse(turn).success) return missing();
  const rows = await db
    .select()
    .from(workspaceMessages)
    .where(
      and(
        eq(workspaceMessages.workspaceId, id),
        turn
          ? or(
              eq(workspaceMessages.id, turn),
              eq(workspaceMessages.replyTo, turn),
            )
          : undefined,
      ),
    )
    .orderBy(asc(workspaceMessages.createdAt), asc(workspaceMessages.id));
  if (turn && !rows.length) return missing();
  return Response.json(
    { messages: rows.map(interrupted) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

type Send = (event: unknown) => void;
function eventStream(run: (send: Send) => Promise<void>) {
  const encoder = new TextEncoder();
  let connected = true;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      connected = false;
    },
    async start(controller) {
      const send = (event: unknown) => {
        if (!connected) return;
        try {
          controller.enqueue(
            encoder.encode("data: " + JSON.stringify(event) + "\n\n"),
          );
        } catch {
          connected = false;
        }
      };
      try {
        await run(send);
      } finally {
        if (connected) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

function replay(user: Message, reply?: Message) {
  if (reply?.runStatus === "complete") {
    return eventStream(async (send) => {
      send({ type: "user_message", message: user });
      send({ type: "done", message: reply });
    });
  }
  if (reply?.runStatus === "running" && !isExpired(reply)) {
    return Response.json(
      {
        code: "in_progress",
        error: "This reply is still running.",
        messageId: reply.id,
      },
      { status: 409 },
    );
  }
  return null;
}
function matches(user: Message, text: string, ids: string[]) {
  return (
    user.content === text &&
    user.attachments.length === ids.length &&
    user.attachments.every((file, i) => file.sourceId === ids[i])
  );
}
const conflict = () =>
  Response.json(
    {
      code: "request_mismatch",
      error: "This request ID belongs to a different message.",
    },
    { status: 409 },
  );

// The same retrieved evidence can be reused after a retry. Changed page text
// gets a new source, preserving the material associated with earlier citations.
function researchRow(workspaceId: string, hit: ResearchSource) {
  if (hit.row) {
    const r = hit.row;
    return {
      id: r.id,
      workspaceId,
      title: r.title,
      url: r.url,
      sourceType: r.sourceType,
      provider: r.provider,
      content: r.content,
      excerpt: r.excerpt,
      metadata: r.metadata,
    };
  }
  const content = hit.content.replaceAll("\u0000", "");
  const title = hit.title.replaceAll("\u0000", "");
  const hash = createHash("sha256")
    .update(
      JSON.stringify([
        workspaceId,
        hit.url,
        hit.evidenceKind,
        hit.provider,
        content,
      ]),
    )
    .digest();
  hash[6] = (hash[6] & 15) | 0x80;
  hash[8] = (hash[8] & 63) | 0x80;
  const hex = hash.toString("hex", 0, 16);
  const id = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
  return {
    id,
    workspaceId,
    title,
    url: hit.url,
    content,
    excerpt: content.slice(0, 500),
    sourceType: hit.evidenceKind === "document" ? "docs" : "web",
    provider: hit.provider,
    metadata: {
      evidenceKind: hit.evidenceKind,
      retrievedAt: new Date().toISOString(),
      readerProvider: hit.readerProvider,
      searchProvider: hit.searchProvider,
    },
  };
}

class TurnFailure extends Error {}

async function answer(
  ws: typeof workspaces.$inferSelect,
  user: Message,
  reply: Message,
  attachments: EvidenceSource[],
  send: Send,
  deep: boolean,
  deadline: number,
) {
  const started = Date.now();
  let outcome = "failed";
  send({ type: "user_message", message: user });
  const guard = and(
    eq(workspaceMessages.id, reply.id),
    eq(workspaceMessages.runStatus, "running"),
    eq(workspaceMessages.runExpiresAt, reply.runExpiresAt!),
  );
  const steps = new Map<string, ActivityStep>();
  const snapshot = () => [...steps.values()];
  let checkpoint: Promise<void> | null = null;
  let dirty = false,
    checkpointing = true;
  function report(step: ActivityStep) {
    steps.set(step.id, step);
    send({ type: "activity", step });
    if (step.status === "running")
      send({ type: "status", message: step.label });
    if (!checkpointing) return;
    dirty = true;
    if (checkpoint) return;
    checkpoint = (async () => {
      while (dirty && checkpointing) {
        dirty = false;
        await db
          .update(workspaceMessages)
          .set({ activity: snapshot() })
          .where(guard);
      }
    })()
      .catch(() => {
        // A later checkpoint and the terminal write both include the full activity.
      })
      .finally(() => {
        checkpoint = null;
      });
  }
  async function drain() {
    checkpointing = false;
    await checkpoint;
  }
  let raw = "",
    provider = "",
    model = "";
  let candidates: CitationRef[] = [];
  const traces: ToolTrace[] = [modeTrace(deep)];
  try {
    const researchEnd = Math.min(
      Date.now() + (deep ? 100000 : 52000),
      deadline - (deep ? 85000 : 60000),
    );
    const { picked, datasets, notes, generic } = await workspaceResearch(
      ws,
      user,
      attachments,
      deep,
      report,
      traces,
      researchEnd,
    );
    const prepare = startActivity(
      report,
      "parse",
      "parse",
      "Prepare evidence for the answer",
      {
        detail: attachments.length
          ? "Reading " + attachments.length + " selected files and the notebook"
          : "Reading retrieved text and the notebook",
      },
    );
    const fresh = picked.map((hit) => researchRow(ws.id, hit));
    let savedSources = true;
    const newSources = fresh.filter((_, i) => !picked[i].row);
    if (newSources.length) {
      try {
        await db
          .insert(workspaceSources)
          .values(newSources)
          .onConflictDoUpdate({
            target: workspaceSources.id,
            set: {
              metadata: sql`${workspaceSources.metadata} || excluded.metadata`,
            },
          });
      } catch {
        savedSources = false;
      }
    }
    const unsaved = new Set(
      picked
        .map((hit, i) => (hit.row ? null : fresh[i].id))
        .filter((id): id is string => Boolean(id)),
    );
    const pages = picked.filter((r) => r.evidenceKind === "page").length;
    const snippets = picked.filter((r) => r.evidenceKind === "snippet").length;
    const docs = picked.filter((r) => r.evidenceKind === "document").length;
    const summary =
      pages +
      " extracted pages, " +
      snippets +
      " search snippets, " +
      docs +
      " document excerpts" +
      (datasets.size
        ? "; " + datasets.size + " related datasets in context"
        : "");
    const context = await buildContextMessages({
      ws,
      userText: user.content,
      turnDate: user.createdAt,
      attachments,
      fresh,
      researchStatus:
        summary +
        (generic
          ? ". Broad source-evaluation search; use only if relevant to this request."
          : ""),
      datasets,
      researchNotes: notes,
      onAttachment: (source) => {
        const finish = startActivity(
          report,
          "file-" + source.id,
          "parse",
          "Read attachment · " + source.title,
        );
        return (characters) =>
          finish(
            characters ? "completed" : "partial",
            characters
              ? characters.toLocaleString("en-US") +
                  " characters of saved " +
                  (source.sourceType === "audio"
                    ? "transcript"
                    : source.sourceType === "image"
                      ? "image description"
                      : "text") +
                  " included"
              : "No readable text in the saved file",
          );
      },
    });
    candidates = context.citations;
    if (!savedSources) {
      candidates = candidates.map((c) =>
        c.sourceId && unsaved.has(c.sourceId)
          ? { ...c, sourceId: undefined }
          : c,
      );
    }
    const attachmentDetail = attachments.length
      ? ". Read " +
        context.readableAttachments +
        "/" +
        attachments.length +
        " selected files (" +
        context.attachedCharacters.toLocaleString("en-US") +
        " characters)."
      : ".";
    prepare(
      context.unread.length ||
        context.missingDataset ||
        !savedSources ||
        !fresh.length
        ? "partial"
        : "completed",
      summary +
        attachmentDetail +
        (context.unread.length
          ? " No readable text for: " + context.unread.join(", ") + "."
          : "") +
        (context.missingDataset
          ? " The active dataset could not be loaded."
          : "") +
        (!savedSources
          ? " Sources could not be saved to the library; public links are available."
          : ""),
    );
    let messages = context.messages;
    const reviewMs = Math.min(45000, deadline - Date.now() - 45000);
    if (deep && reviewMs > 3000) {
      messages = await reviewedMessages(messages, report, {
        signal: AbortSignal.timeout(reviewMs),
        onAttempt: recordModel(traces, "draft review"),
      });
    } else if (deep) {
      startActivity(
        report,
        "review",
        "generate",
        "Check the draft against its sources",
      )("partial", "Time remaining reserved for the final answer");
    }
    const generate = startActivity(
      report,
      "generate",
      "generate",
      messages !== context.messages
        ? "Revise the answer"
        : "Generate the answer",
    );
    const generationMs = Math.max(
      1,
      Math.min(150000, deadline - Date.now() - 12000),
    );
    for await (const event of streamMoxieReply(messages, {
      signal: AbortSignal.timeout(generationMs),
      task: deep ? "synthesis" : undefined,
      onAttempt: recordModel(traces, "final answer"),
    })) {
      if (event.type === "error") throw new TurnFailure(event.message);
      if (event.type === "delta") {
        raw += event.text;
        send(event);
      } else {
        provider = event.meta.provider;
        model = event.meta.model;
      }
    }
    const answer = citedAnswer(raw, candidates);
    if (!answer.content.trim())
      throw new TurnFailure(
        "The model returned no answer. You can retry this turn.",
      );
    generate("completed", "Answer generated with " + model, provider);
    startActivity(report, "save", "save", "Save the reply");
    await drain();
    const saved: ActivityStep = {
      ...steps.get("save")!,
      status: "completed",
      finishedAt: new Date().toISOString(),
      detail:
        "Answer and " + answer.citations.length + " cited references saved",
    };
    const [[completed]] = await db.batch([
      db
        .update(workspaceMessages)
        .set({
          ...answer,
          provider,
          modelUsed: model,
          toolTraces: traces,
          runStatus: "complete",
          runExpiresAt: null,
          activity: snapshot().map((step) =>
            step.id === saved.id ? saved : step,
          ),
        })
        .where(guard)
        .returning(),
      db
        .update(workspaces)
        .set({ updatedAt: new Date() })
        .where(eq(workspaces.id, ws.id)),
    ]);
    if (!completed)
      throw new TurnFailure(
        "This turn was restarted. Reload to see the current reply.",
      );
    outcome = "complete";
    report(saved);
    send({ type: "done", message: completed });
  } catch (error) {
    await drain();
    const message =
      error instanceof TurnFailure
        ? error.message
        : "The reply could not be completed. Your question is saved. You can retry this turn.";
    const ended = new Date().toISOString();
    const active = snapshot().filter((step) => step.status === "running");
    for (const step of active)
      report({ ...step, status: "error", finishedAt: ended, detail: message });
    if (!active.length)
      report({
        id: "interrupted",
        stage: raw ? "save" : "generate",
        label: "Reply interrupted",
        startedAt: ended,
        finishedAt: ended,
        status: "error",
        detail: message,
      });
    await db
      .update(workspaceMessages)
      .set({
        ...citedAnswer(raw, candidates),
        activity: snapshot(),
        toolTraces: traces,
        provider: provider || null,
        modelUsed: model || null,
        runStatus: "failed",
        runExpiresAt: null,
      })
      .where(guard)
      .catch(() => {
        /* The expired lease makes a lost connection retryable. */
      });
    send({ type: "error", message, messageId: reply.id });
  } finally {
    const tags = { mode: deep ? "deep" : "standard", outcome };
    metric("research.turns", 1, tags);
    metric("research.duration_ms", Date.now() - started, tags);
  }
}

export async function POST(req: Request, { params }: Params) {
  const deadline = Date.now() + maxDuration * 1000;
  const { id } = await params;
  const ws = await ownedWorkspace(id);
  if (!ws) return missing();
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Check your message and attached files.",
      },
      { status: 400 },
    );
  const { content, attachmentIds, requestId, deep } = parsed.data;
  const turnId = requestId ?? randomUUID();
  let effectiveDeep = deep ?? false;
  function serve(accepted: Message, reply: Message, files: EvidenceSource[]) {
    const run = (send: Send) =>
      answer(ws!, accepted, reply, files, send, effectiveDeep, deadline);
    if (
      req.headers
        .get("prefer")
        ?.split(",")
        .some((v) => v.trim() === "respond-async")
    ) {
      const location = new URL(req.url);
      location.searchParams.set("requestId", turnId);
      after(() => run(() => {}));
      return Response.json(
        { requestId: turnId, messageId: reply.id },
        {
          status: 202,
          headers: {
            Location: location.pathname + location.search,
            "Preference-Applied": "respond-async",
            "Cache-Control": "private, no-store",
          },
        },
      );
    }
    // Keep this same execution alive on a client disconnect. Reopening the
    // notebook polls the persisted steps under the existing ownership check.
    let finished!: Promise<void>;
    const response = eventStream((send) => (finished = run(send)));
    after(() => finished);
    return response;
  }
  const userFilter = and(
    eq(workspaceMessages.id, turnId),
    eq(workspaceMessages.workspaceId, ws.id),
    eq(workspaceMessages.role, "user"),
  );
  const replyFilter = and(
    eq(workspaceMessages.replyTo, turnId),
    eq(workspaceMessages.workspaceId, ws.id),
  );
  const [prior, rows] = await Promise.all([
    requestId ? db.select().from(workspaceMessages).where(userFilter) : [],
    attachmentIds.length
      ? db
          .select()
          .from(workspaceSources)
          .where(
            and(
              eq(workspaceSources.workspaceId, id),
              inArray(workspaceSources.id, attachmentIds),
            ),
          )
      : [],
  ]);
  let user: Message | undefined = prior[0];
  if (user) {
    if (!matches(user, content, attachmentIds)) return conflict();
    const [previous] = await db
      .select()
      .from(workspaceMessages)
      .where(replyFilter);
    effectiveDeep = turnIsDeep(user, previous);
    if (deep !== undefined && effectiveDeep !== deep) return conflict();
    const response = replay(user, previous);
    if (response) return response;
  }
  if (rows.length !== attachmentIds.length) {
    return Response.json(
      {
        error:
          "One or more attachments are unavailable in this project. Remove the missing files and try again.",
      },
      { status: 400 },
    );
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  const attachments = attachmentIds.map((sourceId) => byId.get(sourceId)!);
  const lease = new Date(deadline + 15000);
  const run = {
    content: "",
    runStatus: "running" as const,
    runExpiresAt: lease,
    activity: [],
    citations: [],
    toolTraces: [modeTrace(effectiveDeep)],
    provider: null,
    modelUsed: null,
  };
  if (!user) {
    const labels: AttachmentRef[] = attachments.map((row) => ({
      sourceId: row.id,
      title: row.title,
      sourceType: row.sourceType,
      mime:
        typeof row.metadata.mime === "string" ? row.metadata.mime : undefined,
    }));
    try {
      // Accept a question and create its recoverable reply in one transaction.
      const [[created], [reply]] = await db.batch([
        db
          .insert(workspaceMessages)
          .values({
            id: turnId,
            workspaceId: id,
            role: "user",
            content,
            attachments: labels,
            toolTraces: [modeTrace(effectiveDeep)],
          })
          .returning(),
        db
          .insert(workspaceMessages)
          .values({
            ...run,
            workspaceId: id,
            role: "assistant",
            replyTo: turnId,
            createdAt: sql`clock_timestamp()`,
          })
          .returning(),
      ]);
      return serve(created, reply, attachments);
    } catch (error) {
      const pg = error as { code?: string; cause?: { code?: string } };
      if ((pg.cause?.code ?? pg.code) !== "23505") {
        return Response.json(
          { error: "Could not save your message. Try again." },
          { status: 503 },
        );
      }
      // A concurrent submission with this key already committed.
      [user] = await db.select().from(workspaceMessages).where(userFilter);
      if (!user || !matches(user, content, attachmentIds)) return conflict();
      effectiveDeep = turnIsDeep(user);
      if (deep !== undefined && effectiveDeep !== deep) return conflict();
      run.toolTraces = [modeTrace(effectiveDeep)];
    }
  }
  const [reply] = await db
    .insert(workspaceMessages)
    .values({ ...run, workspaceId: id, role: "assistant", replyTo: user.id })
    .onConflictDoUpdate({
      target: workspaceMessages.replyTo,
      set: run,
      setWhere: or(
        eq(workspaceMessages.runStatus, "failed"),
        lt(workspaceMessages.runExpiresAt, new Date()),
      ),
    })
    .returning();
  if (!reply) {
    const [previous] = await db
      .select()
      .from(workspaceMessages)
      .where(replyFilter);
    return (
      replay(user, previous) ??
      Response.json(
        { error: "The reply changed while starting. Retry this message." },
        { status: 409 },
      )
    );
  }
  return serve(user, reply, attachments);
}
