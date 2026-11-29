"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  Globe2,
  Loader2,
  MessagesSquare,
} from "lucide-react";
import { Markdown } from "../markdown";
import { request, message } from "@/lib/client";
import type {
  ChatMessage,
  CitationRef,
  ToolTrace,
  Workspace,
} from "@/lib/types";

export default function ChatTab({ workspace }: { workspace: Workspace }) {
  const url = "/api/workspaces/" + workspace.id,
    [list, setList] = useState<ChatMessage[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [text, setText] = useState(""),
    [web, setWeb] = useState(false),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState(""),
    [phase, setPhase] = useState(""),
    [pending, setPending] = useState("");
  const input = useRef<HTMLTextAreaElement>(null),
    end = useRef<HTMLDivElement>(null),
    feed = useRef<HTMLDivElement>(null),
    atEnd = useRef(true);
  const load = useCallback(async () => {
    try {
      const r = await request<{ messages: ChatMessage[] }>(url + "/messages");
      setList(r.messages);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  useEffect(() => {
    if (atEnd.current && feed.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [list, draft, pending]);
  async function send() {
    const question = text.trim();
    if (!question || busy) return;
    setError("");
    setBusy(true);
    setPending(question);
    setText("");
    setDraft("");
    setPhase(web ? "Looking up sources…" : "Reading your project…");
    atEnd.current = true;
    try {
      const r = await fetch(url + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: question, research: web }),
      });
      if (!r.ok || !r.body)
        throw Error("Couldn’t start the conversation. Try again.");
      const reader = r.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "",
        completed = false;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let cut;
        while ((cut = buffer.indexOf("\n\n")) >= 0) {
          const part = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          if (!part.startsWith("data:")) continue;
          const ev = JSON.parse(part.slice(5));
          if (ev.type === "status") setPhase(ev.message);
          if (ev.type === "delta") setDraft((v) => v + ev.text);
          if (ev.type === "user_message") {
            setList((v) =>
              v.some((m) => m.id === ev.message.id) ? v : [...v, ev.message],
            );
            setPending("");
          }
          if (ev.type === "done") {
            setList((v) => [...v, ev.message]);
            setDraft("");
            completed = true;
          }
          if (ev.type === "error") throw Error(ev.message);
        }
      }
      if (!completed)
        throw Error("The reply was interrupted. Your question is saved.");
    } catch (e) {
      setError(message(e));
      await load();
      setText(question);
    } finally {
      setBusy(false);
      setPending("");
      setDraft("");
    }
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
          <p className="quiet-block" role="status">
            Reading conversation…
          </p>
        ) : !list.length && !pending && !busy ? (
          <div className="conversation-start">
            <MessagesSquare size={30} strokeWidth={1.4} />
            <h2>What are you working through?</h2>
            <p>
              Ask about your question, a saved source or something you noticed
              in the data.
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
        ) : null}
        {list.map((m) =>
          m.role === "user" ? (
            <div className="user-turn" key={m.id}>
              <b>You</b>
              <p>{m.content}</p>
            </div>
          ) : (
            <Reply key={m.id} m={m} base={url} workspaceId={workspace.id} />
          ),
        )}
        {pending && (
          <div className="user-turn">
            <b>You</b>
            <p>{pending}</p>
          </div>
        )}
        {busy && (
          <div className="model-turn">
            <b>Moxie</b>
            {draft ? (
              <Markdown>{draft}</Markdown>
            ) : (
              <p role="status" className="working">
                <Loader2 className="spin" size={15} />
                {phase}
              </p>
            )}
          </div>
        )}
        <div ref={end} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          aria-label="Message Moxie"
          ref={input}
          value={text}
          maxLength={8000}
          rows={2}
          placeholder="Ask about this project…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div>
          <button
            type="button"
            className={"small-action " + (web ? "active" : "")}
            aria-pressed={web}
            onClick={() => setWeb(!web)}
          >
            <Globe2 size={15} />
            Web research
          </button>
          <button
            className="send"
            disabled={busy || !text.trim()}
            aria-label="Send message"
          >
            <ArrowUp size={19} />
          </button>
        </div>
      </form>
    </div>
  );
}
function Reply({
  m,
  base,
  workspaceId,
}: {
  m: ChatMessage;
  base: string;
  workspaceId: string;
}) {
  const [state, setState] = useState("idle"),
    [error, setError] = useState("");
  const href = (c: CitationRef) =>
    c.url ||
    "/workspace/" +
      workspaceId +
      "?tab=" +
      (c.provider === "10alytics" ? "data" : "sources") +
      (c.sourceId ? "#source-" + c.sourceId : "");
  const linked = m.content.replace(/\[S(\d+)\](?!\()/g, (match, n) => {
    const c = m.citations.find((x) => x.index === Number(n));
    return c
      ? "[S" + n + "](<" + href(c).replace(/[<>\s]/g, encodeURIComponent) + ">)"
      : match;
  });
  return (
    <article className="model-turn">
      <div className="turn-meta">
        <b>Moxie</b>
        {m.provider && (
          <small title={m.modelUsed ?? ""}>
            {m.provider} · {m.modelUsed}
          </small>
        )}
      </div>
      <Markdown>{linked}</Markdown>
      {m.toolTraces.map((t: ToolTrace, i) => (
        <small key={i} className="trace">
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
              [S{c.index}] {c.title}
            </a>
          ))}
        </details>
      )}
      <button
        className="save-note"
        disabled={state !== "idle"}
        onClick={async () => {
          setState("busy");
          setError("");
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
          } catch (e) {
            setState("idle");
            setError(message(e));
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
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
