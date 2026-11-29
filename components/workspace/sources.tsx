"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Download,
  FileUp,
  Link2,
  Plus,
  Trash2,
} from "lucide-react";
import { Dialog } from "../dialog";
import { Markdown } from "../markdown";
import { request, message } from "@/lib/client";
import type { Workspace, WorkspaceSource } from "@/lib/types";

async function readText(file: File): Promise<string | null> {
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const task = pdf.getDocument({ data: await file.arrayBuffer() });
    const document = await task.promise;
    try {
      let text = "";
      for (
        let i = 1;
        i <= Math.min(document.numPages, 60) && text.length < 60000;
        i++
      ) {
        const page = await document.getPage(i);
        const layer = await page.getTextContent();
        text +=
          layer.items.map((item) => ("str" in item ? item.str : "")).join(" ") +
          "\n";
      }
      return text.trim().slice(0, 60000);
    } finally {
      await task.destroy();
    }
  }
  if (/\.(csv|tsv)$/i.test(file.name)) {
    const Papa = (await import("papaparse")).default;
    const csv = Papa.parse<Record<string, string>>(await file.text(), {
      header: true,
      skipEmptyLines: "greedy",
    });
    return [
      csv.data.length + " rows",
      "Columns: " + (csv.meta.fields ?? []).join(", "),
      JSON.stringify(csv.data.slice(0, 200)),
    ]
      .join("\n")
      .slice(0, 60000);
  }
  return /\.(txt|md|json)$/i.test(file.name)
    ? (await file.text()).slice(0, 60000)
    : null;
}
export default function SourcesTab({ workspace }: { workspace: Workspace }) {
  const base = "/api/workspaces/" + workspace.id,
    input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<WorkspaceSource[]>([]),
    [loading, setLoading] = useState(true),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [read, setRead] = useState<WorkspaceSource | null>(null),
    [remove, setRemove] = useState<WorkspaceSource | null>(null),
    [status, setStatus] = useState("");
  const load = useCallback(async () => {
    try {
      const d = await request<{ sources: WorkspaceSource[] }>(
        base + "/sources",
      );
      setRows(d.sources);
      const id = window.location.hash.replace("#source-", "");
      if (id) setRead(d.sources.find((s) => s.id === id) ?? null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [base]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  async function action(name: string, fn: () => Promise<void>) {
    setError("");
    setStatus("");
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }
  async function upload(file: File) {
    await action("upload", async () => {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Choose a file under 20 MB.");
      const extracted = await readText(file);
      const form = new FormData();
      form.set("file", file);
      if (extracted !== null) form.set("content", extracted);
      const r = await fetch(base + "/upload", { method: "POST", body: form });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(data.error || "File upload failed.");
      setRows((v) => [data.source, ...v]);
      setStatus(data.notice || "Added to the source library.");
    });
  }
  return (
    <section className="source-panel">
      <p>
        Collect readings, datasets and lecture notes. Moxie can cite them in
        this project.
      </p>
      <form
        className="source-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          void action("url", async () => {
            const r = await request<{ source: WorkspaceSource }>(
              base + "/sources",
              "POST",
              { url: url.trim() },
            );
            setRows((v) => [r.source, ...v]);
            setUrl("");
            setStatus("Page added to your sources.");
          });
        }}
      >
        <label htmlFor="source-url">Read a web page</label>
        <div>
          <Link2 size={17} />
          <input
            type="url"
            id="source-url"
            value={url}
            placeholder="https://…"
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <button className="action primary" disabled={!!busy || !url.trim()}>
            {busy === "url" ? "Reading…" : "Add source"}
            <Plus size={15} />
          </button>
        </div>
      </form>
      <div className="upload-zone">
        <FileUp size={23} />
        <div>
          <strong>Upload research material</strong>
          <small>PDF, CSV, text, image or audio · up to 20 MB</small>
        </div>
        <button
          className="small-action"
          disabled={!!busy}
          onClick={() => input.current?.click()}
        >
          {busy === "upload" ? "Importing…" : "Choose file"}
        </button>
        <input
          ref={input}
          aria-label="Upload research material"
          type="file"
          accept=".pdf,.csv,.tsv,.txt,.md,.json,image/png,image/jpeg,image/gif,image/webp,audio/*"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void upload(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="success">
          {status}
        </p>
      )}
      <div className="section-head">
        <h2>
          Saved sources <span className="count">{rows.length}</span>
        </h2>
      </div>
      {loading ? (
        <p>Reading library…</p>
      ) : rows.length === 0 ? (
        <div className="empty-row">
          <BookOpen />
          <div>
            <h3>No sources collected yet</h3>
            <p>
              Add a reading above, or turn on web research in the conversation.
            </p>
          </div>
        </div>
      ) : (
        <ul className="resource-list">
          {rows.map((s) => (
            <li key={s.id} id={"source-" + s.id}>
              <button className="row-main" onClick={() => setRead(s)}>
                <BookOpen size={19} />
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    {s.sourceType} · {s.provider}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
              <button
                className="icon-button destructive"
                disabled={!!busy}
                onClick={() => setRemove(s)}
                aria-label={"Delete " + s.title}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {read && (
        <Dialog
          title={read.title}
          onClose={() => {
            if (!busy) setRead(null);
          }}
        >
          <p className="meta">
            {read.sourceType} · {read.provider}
          </p>
          <div className="source-reading">
            {read.content ? (
              <Markdown>{read.content}</Markdown>
            ) : (
              <p>{read.excerpt}</p>
            )}
          </div>
          <div className="evidence-actions">
            {read.url && (
              <a
                className="small-action"
                href={read.url}
                rel="noreferrer"
                target="_blank"
              >
                Original source <ArrowUpRight size={14} />
              </a>
            )}
            {read.storageKey && (
              <a
                className="small-action"
                href={
                  "/api/files?" + new URLSearchParams({ key: read.storageKey })
                }
                target="_blank"
                rel="noreferrer"
              >
                <Download size={14} />
                Original file
              </a>
            )}
            {["image", "audio"].includes(read.sourceType) && (
              <button
                className="action primary"
                disabled={!!busy}
                onClick={() =>
                  void action("analysis", async () => {
                    await request(
                      base +
                        (read.sourceType === "image"
                          ? "/analyze"
                          : "/transcribe"),
                      "POST",
                      { sourceId: read.id },
                    );
                    setRead(null);
                    await load();
                    setStatus(
                      read.sourceType === "image"
                        ? "Analysis saved to the source."
                        : "Transcript saved to field notes.",
                    );
                  })
                }
              >
                {busy
                  ? "Working…"
                  : read.sourceType === "image"
                    ? "Analyze image"
                    : "Transcribe audio"}
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Dialog>
      )}
      {remove && (
        <Dialog
          title="Remove source?"
          onClose={() => {
            if (!busy) setRemove(null);
          }}
        >
          <p>Remove “{remove.title}” from this project?</p>
          <div className="dialog-actions">
            <button
              className="action outline"
              disabled={!!busy}
              onClick={() => setRemove(null)}
            >
              Keep source
            </button>
            <button
              className="action danger"
              disabled={!!busy}
              onClick={() =>
                void action("delete", async () => {
                  await request(
                    base + "/sources?sourceId=" + remove.id,
                    "DELETE",
                  );
                  setRows((v) => v.filter((s) => s.id !== remove.id));
                  setRemove(null);
                })
              }
            >
              Remove source
            </button>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </section>
  );
}
