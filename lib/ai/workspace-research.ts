import "server-only";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { db, workspaceMessages, workspaceNotes, workspaces } from "@/lib/db";
import { collectionFor, collections } from "@/lib/collections";
import { datasetMatches } from "@/lib/dataset-matches";
import {
  datasetEvidence,
  type EvidenceSource,
  type ResearchNote,
} from "./context";
import {
  chooseResearchTool,
  judgeSufficiency,
  researchAngles,
} from "./research-agent";
import {
  excerptFor,
  readKey,
  researchMemory,
  selectEvidence,
} from "./research-evidence";
import { researchRequest } from "./research-input";
import {
  pageSource,
  readResearchPage,
  runResearch,
  startActivity,
  type ReportActivity,
  type ResearchOptions,
  type ResearchSource,
} from "./tools";
import type { ModelAttempt } from "./router";
import type { ToolTrace } from "../types";

type Workspace = typeof workspaces.$inferSelect;
type Message = typeof workspaceMessages.$inferSelect;

export function recordModel(traces: ToolTrace[], task: string) {
  return ({
    provider,
    model,
    status,
    latencyMs,
    inputTokens,
    outputTokens,
    fellBack,
  }: ModelAttempt) => {
    traces.push({
      tool: "model",
      query: task,
      provider,
      model,
      status,
      ms: latencyMs,
      inputTokens,
      outputTokens,
      fellBack,
    });
  };
}

export async function workspaceResearch(
  ws: Workspace,
  user: Message,
  attachments: EvidenceSource[],
  deep: boolean,
  report: ReportActivity,
  traces: ToolTrace[],
  deadline: number,
) {
  const understand = startActivity(
    report,
    "understand",
    "parse",
    "Understand the question",
  );
  const request = researchRequest(
    user.content,
    attachments.map((file) => file.title),
    collectionFor(ws.activeDataset)?.title,
  );
  const prior = await db
    .select({
      role: workspaceMessages.role,
      content: workspaceMessages.content,
      toolTraces: workspaceMessages.toolTraces,
    })
    .from(workspaceMessages)
    .where(
      and(
        eq(workspaceMessages.workspaceId, ws.id),
        lt(workspaceMessages.createdAt, user.createdAt),
        or(
          eq(workspaceMessages.role, "user"),
          eq(workspaceMessages.runStatus, "complete"),
        ),
      ),
    )
    .orderBy(desc(workspaceMessages.createdAt))
    .limit(16);
  const memory = researchMemory(
    prior.filter((row) => row.role === "assistant"),
  );
  if (request.generic && memory.topic) {
    request.query = memory.topic;
    request.generic = false;
  }
  if (!request.generic)
    traces.push({
      tool: "public_topic",
      query: request.query,
      provider: "request",
      status: "completed",
    });
  understand(
    "completed",
    request.generic ? "Using a general source-evaluation query" : request.query,
  );

  const remaining = () => Math.max(1, deadline - Date.now());
  const signal = AbortSignal.timeout(remaining());
  const options: ResearchOptions = {
    workspaceId: ws.id,
    reads: new Map(),
    signal,
  };
  const run = { signal, onAttempt: recordModel(traces, "research decision") };
  const searched = new Set<string>();
  const rounds: ResearchSource[][] = [];
  const pool = (limit = 12) => selectEvidence(rounds, limit, request.direct);
  async function search(query: string, id: string, primary = false) {
    if (searched.has(query.toLowerCase()) || signal.aborted) return [];
    searched.add(query.toLowerCase());
    const bundle = await runResearch(
      primary ? request : { query, direct: [], generic: false },
      report,
      {
        ...options,
        budgetMs: Math.min(27500, remaining()),
        idPrefix: id + "-",
      },
    );
    traces.push(...bundle.traces);
    return bundle.results;
  }
  const matching = startActivity(
    report,
    "datasets",
    "parse",
    "Match related datasets",
  );
  const matches = datasetMatches(
    collections,
    user.content,
    prior
      .filter((r) => r.role === "user")
      .slice(0, 2)
      .map((r) => r.content)
      .join(" "),
    [ws.title, ws.topic, ws.description].join(" "),
  )
    .filter((c) => c.file !== ws.activeDataset)
    .slice(0, 3);
  matching(
    "completed",
    matches.map((c) => c.title).join(" · ") || "No related catalog entries",
  );
  const datasets = new Map<string, string>();
  const publicDatasets = new Set(
    datasetMatches(collections, request.query, "", "").map((c) => c.file),
  );
  async function inspectDataset(file: string) {
    const item = collectionFor(file)!;
    const finish = startActivity(
      report,
      "dataset-" + file,
      "read",
      "Inspect " + item.title,
      { provider: item.publisher, url: item.sourceUrl },
    );
    // Use only the public question in evidence that can go to the web planner.
    const material = await datasetEvidence(file, request.query, ws.id).catch(
      () => "",
    );
    if (material) datasets.set(file, material);
    finish(
      material ? "completed" : "partial",
      material
        ? "Publisher observations available for citation"
        : "Snapshot unavailable",
    );
    traces.push({
      tool: "query_dataset",
      provider: "catalog",
      query: file,
      status: material ? "completed" : "error",
    });
    return material;
  }

  let reserveQueries: string[] = [];
  async function additionalAngles() {
    if (request.generic || (request.direct.length && !deep)) return [];
    const finish = startActivity(
      report,
      "plan",
      "search",
      deep ? "Plan research questions" : "Expand the search",
    );
    try {
      const angles = await researchAngles(request.query, memory, deep, run);
      finish(
        angles.length ? "completed" : "partial",
        angles.map((a) => (deep ? a.question : a.query)).join(" · ") ||
          "Using the original question",
      );
      const parallel = deep ? Math.min(2, Math.max(1, angles.length - 1)) : 2;
      reserveQueries = angles.slice(parallel).map((a) => a.query);
      return await Promise.all(
        angles.slice(0, parallel).map((a, i) => search(a.query, "angle-" + i)),
      );
    } catch {
      finish("partial", "Planning unavailable. Using the original search.");
      return [];
    }
  }
  const [primary, extras] = await Promise.all([
    search(request.query, "primary", true),
    additionalAngles(),
    Promise.all(
      matches.slice(0, deep ? 1 : 3).map((item) => inspectDataset(item.file)),
    ),
  ]);
  rounds.push(primary, ...extras);
  const webSummary = () =>
    pool(10).map((r) => ({
      title: r.title,
      kind: r.evidenceKind,
      text: excerptFor(r.content, 650, request.query),
    }));
  const coverage = startActivity(
    report,
    "judge",
    "parse",
    "Check evidence coverage",
  );
  let gap = "";
  try {
    const verdict = await judgeSufficiency(
      request.query,
      {
        sources: webSummary(),
        publicDatasets: [...datasets]
          .filter(([file]) => publicDatasets.has(file))
          .map(([file, text]) => ({
            file,
            text: excerptFor(text, 800, request.query),
          })),
      },
      [...searched, ...memory.queries].slice(0, 14),
      run,
    );
    if (!verdict.sufficient) gap = verdict.query || request.query;
    else if (memory.gaps.includes(request.query))
      traces.push({
        tool: "gap_resolved",
        query: request.query,
        provider: "research",
        status: "completed",
      });
    coverage(
      verdict.sufficient ? "completed" : "partial",
      verdict.sufficient
        ? "Public evidence covers the research question"
        : verdict.missing || "More evidence would help",
    );
  } catch {
    coverage(
      "partial",
      "Coverage check unavailable. Using the evidence retrieved.",
    );
    if (!pool().length && !request.generic)
      gap = request.query + " primary source";
  }
  if (gap) {
    let closed = false;
    if (!searched.has(gap.toLowerCase()) && remaining() > 6000) {
      const found = await search(gap, "gap");
      rounds.unshift(found);
      if (
        found.some((hit) => hit.evidenceKind !== "snippet") &&
        remaining() > 5000
      ) {
        const check = startActivity(
          report,
          "recheck",
          "parse",
          "Check the follow-up evidence",
        );
        const verdict = await judgeSufficiency(
          gap,
          webSummary(),
          [...searched],
          run,
        ).catch(() => null);
        closed = verdict?.sufficient === true;
        check(
          closed ? "completed" : "partial",
          closed
            ? "Evidence covers the open question"
            : verdict?.missing || "The open question is saved for follow-up",
        );
      }
    }
    traces.push({
      tool: closed ? "gap_resolved" : "gap",
      query: gap,
      provider: "research",
      status: "completed",
    });
  }

  let notes: ResearchNote[] = [];
  const used = new Set<string>();
  const observations: { tool: string; result: string }[] = [];
  for (let i = 0; deep && i < 3 && remaining() > 7000; i++) {
    const choices: {
      id: string;
      label: string;
      execute: () => Promise<string>;
    }[] = [];
    for (const query of reserveQueries.filter(
      (q) => !searched.has(q.toLowerCase()),
    )) {
      choices.push({
        id: "search " + query,
        label: "Search for " + query,
        execute: async () => {
          const found = await search(query, "tool-" + i);
          rounds.unshift(found);
          return found.map((r) => r.title).join(" · ");
        },
      });
    }
    if (!choices.length && !request.generic) {
      choices.push({
        id: "refine",
        label: "Search a new angle on the public question",
        execute: async () => {
          const angles = await researchAngles(
            request.query,
            { ...memory, queries: [...searched, ...memory.queries] },
            false,
            run,
          );
          if (!angles.length) return "";
          const found = await search(angles[0].query, "tool-" + i);
          rounds.unshift(found);
          return found.map((r) => r.title).join(" · ");
        },
      });
    }
    for (const hit of pool(32)
      .filter((r) => r.evidenceKind === "snippet")
      .slice(0, 4)) {
      choices.push({
        id: "read " + readKey(hit.url),
        label: "Read page · " + hit.title,
        execute: async () => {
          const found = await readResearchPage(
            hit.url,
            false,
            request.query,
            AbortSignal.any([signal, AbortSignal.timeout(10000)]),
            options,
          );
          const doc = pageSource(hit.url, found);
          rounds.unshift([doc]);
          traces.push({
            tool: "read",
            query: hit.url,
            provider: doc.provider,
            status: "completed",
            count: 1,
          });
          return excerptFor(doc.content, 700, user.content);
        },
      });
    }
    for (const item of matches.filter((item) => !datasets.has(item.file))) {
      choices.push({
        id: "dataset " + item.file,
        label: "Query dataset · " + item.title,
        execute: async () =>
          excerptFor(await inspectDataset(item.file), 750, user.content),
      });
    }
    choices.push({
      id: "notes",
      label: "Read project field notes",
      execute: async () => {
        const rows = await db
          .select({
            id: workspaceNotes.id,
            title: workspaceNotes.title,
            content: workspaceNotes.content,
          })
          .from(workspaceNotes)
          .where(eq(workspaceNotes.workspaceId, ws.id))
          .orderBy(desc(workspaceNotes.updatedAt))
          .limit(20);
        const terms =
          user.content.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
        const score = (n: ResearchNote) =>
          terms.reduce(
            (total, t) =>
              total +
              Number((n.title + " " + n.content).toLowerCase().includes(t)),
            0,
          );
        notes = rows.sort((a, b) => score(b) - score(a)).slice(0, 4);
        traces.push({
          tool: "read_notes",
          query: "",
          provider: "notebook",
          status: "completed",
          count: notes.length,
        });
        return notes
          .map((n) => excerptFor(n.content, 350, user.content))
          .join("\n");
      },
    });
    const available = choices.filter((choice) => !used.has(choice.id));
    if (!available.length) break;
    const decide = startActivity(
      report,
      "choose-" + i,
      "parse",
      "Choose the next research step",
    );
    const chosen = await chooseResearchTool(
      user.content,
      {
        sources: webSummary(),
        observations,
        attachments: attachments.map((a) =>
          excerptFor(a.content, 350, user.content),
        ),
        datasets: [...datasets].map(([file, text]) => ({
          file,
          text: excerptFor(text, 350, user.content),
        })),
        previouslyRead: memory.read,
      },
      available.map((choice) => choice.label),
      run,
    ).catch(() => null);
    const action = chosen ? available[chosen - 1] : undefined;
    decide(
      chosen === null ? "partial" : "completed",
      action?.label ??
        (chosen === null
          ? "Tool selection unavailable"
          : "Ready to write from the gathered evidence"),
    );
    if (!action || signal.aborted) break;
    used.add(action.id);
    const end = startActivity(report, "tool-" + i, "read", action.label);
    try {
      const result = await action.execute();
      observations.push({
        tool: action.label,
        result: result || "No matching material",
      });
      end(
        result ? "completed" : "partial",
        result
          ? "Evidence returned to the research decision"
          : "No matching material",
      );
    } catch {
      observations.push({ tool: action.label, result: "Unavailable" });
      end("partial", "Source unavailable. Continuing with other evidence.");
    }
  }
  return { picked: pool(), datasets, notes, generic: request.generic };
}
