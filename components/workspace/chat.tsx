"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  Globe2,
  MessagesSquare,
  Paperclip,
  RotateCcw,
  Telescope,
} from "lucide-react";
import { Markdown } from "../markdown";
import { notify } from "../feedback";
import { ListSkeleton } from "../skeletons";
import { DatasetSuggestions } from "./dataset-suggestions";
import { ResearchActivity } from "./research-activity";
import {
  useChatAttachments,
  AttachmentPreviews,
  AttachmentPicker,
} from "./chat-attachments";
import { turnIsDeep } from "@/lib/ai/research-evidence";
import { request, message } from "@/lib/client";
import type {
  ActivityStep,
  AttachmentRef,
  ChatMessage,
  CitationRef,
  Workspace,
} from "@/lib/types";

type Submission = {
  content: string;
  attachmentIds: string[];
  requestId: string;
  deep?: boolean;
};
type StreamEvent =
  | { type: "activity"; step: ActivityStep }
  | { type: "delta"; text: string }
  | { type: "user_message" | "done"; message: ChatMessage }
  | { type: "error"; message: string };
function upsert<T extends { id: string }>(list: T[], item: T) {
  return list.some((old) => old.id === item.id)
    ? list.map((old) => (old.id === item.id ? item : old))
    : [...list, item];
}
export default function ChatTab({
  workspaceId,
  workspace,
  onWorkspaceChange,
}: {
  workspaceId: string;
  workspace: Workspace | null;
  onWorkspaceChange: (workspace: Workspace) => void;
}) {
  const base = "/api/workspaces/" + workspaceId;
  const [list, setList] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [deep, setDeep] = useState(false);
  const [sending, setSending] = useState<Submission | null>(null);
  const [draft, setDraft] = useState("");
  const [steps, setSteps] = useState<ActivityStep[]>([]);
  const attachments = useChatAttachments(workspaceId);
  const input = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const sendingRef = useRef(false);
  const previous = useRef<Submission | null>(null);
  const load = useCallback(async () => {
    const data = await request<{ messages: ChatMessage[] }>(base + "/messages");
    setList(data.messages);
    return data.messages;
  }, [base]);
  useEffect(() => {
    let listening = true;
    request<{ messages: ChatMessage[] }>(base + "/messages")
      .then(({ messages }) => {
        if (listening) setList(messages);
      })
      .catch((e) => {
        if (listening) setError(message(e));
      })
      .finally(() => {
        if (listening) setLoading(false);
      });
    return () => {
      listening = false;
    };
  }, [base]);
  const inProgress = list.some((m) => m.runStatus === "running");
  const busy = Boolean(sending) || inProgress;
  useEffect(() => {
    if (!inProgress || sending) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await request<{ messages: ChatMessage[] }>(
          base + "/messages",
        );
        if (active && !sendingRef.current) setList(data.messages);
      } catch (e) {
        if (active) setError(message(e));
      }
      if (active) timer = setTimeout(poll, 2500);
    }
    timer = setTimeout(poll, 1800);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [base, inProgress, sending]);
  useLayoutEffect(() => {
    if ((list.length || sending) && atEnd.current && feed.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [list, draft, steps, sending]);
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current && el.querySelector(".model-turn, .user-turn"))
        el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  async function submit(turn: Submission, fromComposer: boolean) {
    if (sendingRef.current || inProgress) return;
    sendingRef.current = true;
    setSending(turn);
    setSteps([]);
    setDraft("");
    setError("");
    atEnd.current = true;
    let accepted = false;
    try {
      const response = await fetch(base + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(turn),
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({}));
        throw Error(
          body.error || "Couldn’t start the conversation. Try again.",
        );
      }
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "",
        completed = false;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          let cut;
          while ((cut = buffer.indexOf("\n\n")) !== -1) {
            const part = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            if (!part.startsWith("data:")) continue;
            const event = JSON.parse(part.slice(5)) as StreamEvent;
            if (event.type === "user_message") {
              accepted = true;
              setList((list) => upsert(list, event.message));
              if (fromComposer) {
                setText("");
                attachments.clearSent(turn.attachmentIds);
              }
            } else if (event.type === "activity")
              setSteps((all) => upsert(all, event.step));
            else if (event.type === "delta") setDraft((v) => v + event.text);
            else if (event.type === "done") {
              setList((all) => upsert(all, event.message));
              notify("Reply saved to the conversation.");
              completed = true;
              previous.current = null;
            } else if (event.type === "error") throw Error(event.message);
          }
        }
      } finally {
        reader.releaseLock();
      }
      if (!completed)
        throw Error("The connection closed before the reply finished.");
    } catch (e) {
      const detail = message(e);
      setError(detail);
      notify(detail, "error");
      try {
        const saved = await load();
        if (
          fromComposer &&
          !accepted &&
          saved.some((m) => m.id === turn.requestId)
        ) {
          setText("");
          attachments.clearSent(turn.attachmentIds);
        }
      } catch {
        /* Keep the local draft when the server is unreachable. */
      }
    } finally {
      sendingRef.current = false;
      setSending(null);
      setDraft("");
      setSteps([]);
    }
  }
  function send() {
    const ids = attachments.ready.map((s) => s.id);
    const content =
      text.trim() ||
      (ids.length
        ? "Help me understand the attached material and cite the relevant files."
        : "");
    if (
      !content ||
      busy ||
      loading ||
      attachments.uploading ||
      attachments.hasErrors
    )
      return;
    const prior = previous.current;
    const turn =
      prior?.content === content &&
      prior.attachmentIds.join() === ids.join() &&
      Boolean(prior.deep) === deep
        ? prior
        : {
            requestId: crypto.randomUUID(),
            content,
            attachmentIds: ids,
            deep,
          };
    previous.current = turn;
    void submit(turn, true);
  }
  function retry(user: ChatMessage) {
    const wasDeep = turnIsDeep(
      user,
      list.find((m) => m.replyTo === user.id),
    );
    void submit(
      {
        requestId: user.id,
        content: user.content,
        attachmentIds: (user.attachments ?? []).map((a) => a.sourceId),
        deep: wasDeep,
      },
      false,
    );
  }
  // Keep each reply in the same keyed article as it streams and after it is
  // saved. An open activity disclosure keeps its DOM node and keyboard focus.
  const last = list.at(-1);
  const prompts = list.filter((m) => m.role === "user");
  const turns = list
    .filter((m) => !sending || m.replyTo !== sending.requestId)
    .map((m) =>
      m.role === "user" ? (
        <div className="user-turn" key={m.id}>
          <b>You</b>
          <p>{m.content}</p>
          <SentFiles files={m.attachments ?? []} workspaceId={workspaceId} />
        </div>
      ) : (
        <article className="model-turn" key={"reply-" + (m.replyTo ?? m.id)}>
          {(m.activity?.length > 0 || m.runStatus) && (
            <ResearchActivity steps={m.activity ?? []} status={m.runStatus} />
          )}
          <ReplyBody
            m={m}
            user={list.find((u) => u.id === m.replyTo)}
            base={base}
            workspaceId={workspaceId}
            retry={retry}
            busy={busy}
          />
          {workspace &&
            !busy &&
            m.id === last?.id &&
            m.content.trim() &&
            (!m.runStatus || m.runStatus === "complete") && (
              <DatasetSuggestions
                workspace={workspace}
                question={
                  list.find((u) => u.id === m.replyTo)?.content ??
                  prompts.at(-1)?.content ??
                  ""
                }
                previous={prompts
                  .slice(-3, -1)
                  .map((u) => u.content)
                  .join(" ")}
                onChange={onWorkspaceChange}
              />
            )}
        </article>
      ),
    );
  if (sending) {
    if (!list.some((m) => m.id === sending.requestId)) {
      turns.push(
        <div className="user-turn" key={sending.requestId}>
          <b>You</b>
          <p>{sending.content}</p>
        </div>,
      );
    }
    turns.push(
      <article className="model-turn" key={"reply-" + sending.requestId}>
        <ResearchActivity steps={steps} status="running" />
        {draft && <Markdown>{draft}</Markdown>}
      </article>,
    );
  }
  return (
    <div className="chat-layout">
      <div
        className="chat-feed"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 100;
        }}
      >
        {loading ? (
          <ListSkeleton label="Reading conversation…" />
        ) : (
          !list.length &&
          !sending &&
          !error && (
            <div className="conversation-start">
              <MessagesSquare size={30} strokeWidth={1.4} />
              <h2>What are you working through?</h2>
              <p>
                Ask about a reading, attach a file or point to a figure in your
                data.
              </p>
              <div>
                {[
                  "Help me refine my research question",
                  "What evidence should I collect next?",
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      setText(q);
                      input.current?.focus();
                    }}
                  >
                    {q}
                    <ArrowRight size={15} />
                  </button>
                ))}
              </div>
            </div>
          )
        )}
        {turns}
      </div>
      {error && (
        <p className="error chat-error" role="alert">
          {error}
        </p>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <AttachmentPreviews queue={attachments} disabled={busy} />
        <textarea
          aria-label="Message Moxie"
          ref={input}
          value={text}
          maxLength={8000}
          rows={1}
          disabled={loading}
          readOnly={Boolean(sending)}
          placeholder={
            loading
              ? "Opening the conversation…"
              : attachments.items.length
                ? "Ask about your attachments…"
                : "Ask about this project…"
          }
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="composer-toolbar">
          <div className="composer-tools">
            <AttachmentPicker queue={attachments} disabled={busy} />
            <span
              className="web-always"
              role="img"
              aria-label="Web research on"
              title="Each message searches the web and attempts to read relevant pages."
            >
              <Globe2 size={15} aria-hidden />
              <span aria-hidden>
                Web<span className="web-detail"> research on</span>
              </span>
            </span>
            <button
              type="button"
              className="deep-toggle"
              aria-pressed={deep}
              disabled={busy}
              title="Investigate several sources, then review the draft before answering."
              onClick={() => setDeep((v) => !v)}
            >
              {deep ? (
                <Check size={15} aria-hidden />
              ) : (
                <Telescope size={15} aria-hidden />
              )}{" "}
              Deep research
            </button>
          </div>
          <button
            className="send"
            disabled={
              busy ||
              loading ||
              (!text.trim() && !attachments.ready.length) ||
              attachments.uploading ||
              attachments.hasErrors
            }
            aria-label="Send message"
          >
            <ArrowUp size={19} />
          </button>
        </div>
        {attachments.hasErrors && (
          <small className="attachment-hint">
            Retry or remove the failed files to send this message.
          </small>
        )}
      </form>
    </div>
  );
}

function SentFiles({
  files,
  workspaceId,
}: {
  files: AttachmentRef[];
  workspaceId: string;
}) {
  if (!files.length) return null;
  return (
    <ul className="sent-files">
      {files.map((f) => (
        <li key={f.sourceId}>
          <a
            href={
              "/workspace/" + workspaceId + "?tab=sources#source-" + f.sourceId
            }
          >
            <Paperclip size={13} />
            {f.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

const kindLabel: Record<NonNullable<CitationRef["evidenceKind"]>, string> = {
  snippet: "Search snippet",
  page: "Page text",
  document: "Document",
  attachment: "Attachment",
  dataset: "Dataset",
  note: "Field note",
};
function ReplyBody({
  m,
  user,
  base,
  workspaceId,
  retry,
  busy,
}: {
  m: ChatMessage;
  user?: ChatMessage;
  base: string;
  workspaceId: string;
  retry: (m: ChatMessage) => void;
  busy: boolean;
}) {
  const [state, setState] = useState("idle");
  const href = (c: CitationRef) =>
    c.url ||
    "/workspace/" +
      workspaceId +
      "?tab=" +
      (c.evidenceKind === "dataset" && !c.sourceId
        ? "data"
        : c.evidenceKind === "note"
          ? "notes"
          : "sources") +
      (c.sourceId && c.evidenceKind !== "note" ? "#source-" + c.sourceId : "");
  const linked = m.content.replace(/\[S(\d+)\](?!\()/g, (match, n) => {
    const ref = m.citations.find((c) => c.index === Number(n));
    return ref
      ? "[S" +
          n +
          "](<" +
          href(ref).replace(/[<>\s]/g, encodeURIComponent) +
          ">)"
      : match;
  });
  return (
    <>
      {m.provider && (
        <div className="turn-meta">
          <small>
            {m.provider} · {m.modelUsed}
          </small>
        </div>
      )}
      {linked && <Markdown>{linked}</Markdown>}
      {!m.activity?.length &&
        m.toolTraces?.map((t, i) => (
          <small className="trace" key={i}>
            {t.provider} ·{" "}
            {t.status === "error" ? "unavailable" : (t.count ?? 0) + " results"}
          </small>
        ))}
      {m.citations.length > 0 && (
        <details className="references">
          <summary>Source references ({m.citations.length})</summary>
          {m.citations.map((c) => (
            <a
              key={c.index}
              href={href(c)}
              target={c.url ? "_blank" : undefined}
              rel="noreferrer"
            >
              [S{c.index}] {c.title}{" "}
              {c.evidenceKind && <small>{kindLabel[c.evidenceKind]}</small>}
            </a>
          ))}
        </details>
      )}
      {m.runStatus === "complete" && !m.citations.length && (
        <p className="uncited-reply">
          This reply has no linked citations.{" "}
          <Link href={"/workspace/" + workspaceId + "?tab=sources"}>
            Check the source library
          </Link>
        </p>
      )}
      {m.runStatus === "failed" && user && (
        <button
          className="small-action"
          disabled={busy}
          onClick={() => retry(user)}
        >
          <RotateCcw size={14} />
          Retry reply
        </button>
      )}
      {m.content && m.runStatus !== "failed" && m.runStatus !== "running" && (
        <button
          className="save-note"
          disabled={state !== "idle"}
          onClick={async () => {
            setState("busy");
            try {
              await request(base + "/notes", "POST", {
                title:
                  m.content
                    .replace(/[#*_]/g, "")
                    .split("\n")
                    .find((l) => l.trim())
                    ?.slice(0, 90) || "Conversation note",
                content: linked,
                tags: ["conversation"],
              });
              setState("saved");
              notify("Reply saved to field notes.");
            } catch (e) {
              setState("idle");
              notify(message(e), "error");
            }
          }}
        >
          {state === "saved" ? <Check size={14} /> : <BookmarkPlus size={14} />}{" "}
          {state === "saved"
            ? "Saved to field notes"
            : state === "busy"
              ? "Saving…"
              : "Save to notes"}
        </button>
      )}
    </>
  );
}
