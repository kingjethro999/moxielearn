"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Download,
  FileUp,
  Link2,
  Plus,
  Trash2,
} from "lucide-react";
import { datasetLink } from "@/lib/dataset-links";
import { Dialog } from "../dialog";
import { Markdown } from "../markdown";
import { notify } from "@/components/feedback";
import { ListSkeleton } from "@/components/skeletons";
import { request, message } from "@/lib/client";
import type { Workspace, WorkspaceSource } from "@/lib/types";
import {
  AttachmentPicker,
  AttachmentPreviews,
  useSourceUploads,
} from "./chat-attachments";

export default function SourcesTab({
  workspace,
  onWorkspaceChange,
}: {
  workspace: Workspace;
  onWorkspaceChange: (workspace: Workspace) => void;
}) {
  const base = "/api/workspaces/" + workspace.id;
  const [rows, setRows] = useState<WorkspaceSource[]>([]),
    [loading, setLoading] = useState(true),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [read, setRead] = useState<WorkspaceSource | null>(null),
    [remove, setRemove] = useState<WorkspaceSource | null>(null);
  const uploads = useSourceUploads(workspace.id, {
    purpose: "library",
    onSaved: (source) =>
      setRows((v) => [source, ...v.filter((row) => row.id !== source.id)]),
  });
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
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
    } finally {
      setBusy("");
    }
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
            if (datasetLink(url.trim())) {
              const r = await request<{
                workspace: Workspace;
                notice?: string;
              }>(base + "/datasets", "POST", { url: url.trim() });
              onWorkspaceChange(r.workspace);
              setUrl("");
              await load();
              notify(
                r.notice || "Dataset added to this project.",
                r.notice ? "info" : "success",
              );
              return;
            }
            const r = await request<{ source: WorkspaceSource }>(
              base + "/sources",
              "POST",
              { url: url.trim() },
            );
            setRows((v) => [r.source, ...v]);
            setUrl("");
            notify("Page added to your sources.");
          });
        }}
      >
        <label htmlFor="source-url">Web page or dataset link</label>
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
          <small>PDF, CSV, text, image or audio · up to 20 MB each</small>
        </div>
        <AttachmentPicker
          queue={uploads}
          label="Choose files"
          disabled={!!busy || loading}
        />
      </div>
      <AttachmentPreviews queue={uploads} />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="section-head">
        <h2>
          Saved sources <span className="count">{rows.length}</span>
        </h2>
      </div>
      {loading ? (
        <ListSkeleton label="Reading your source library…" />
      ) : rows.length === 0 ? (
        <div className="empty-row">
          <BookOpen />
          <div>
            <h3>No sources collected yet</h3>
            <p>Add a reading above or attach files in the conversation.</p>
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
                    notify(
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
                  if (
                    workspace.activeDataset === "source:" + remove.id ||
                    (remove.metadata.catalogFile &&
                      workspace.activeDataset === remove.metadata.catalogFile)
                  )
                    onWorkspaceChange({ ...workspace, activeDataset: null });
                  notify("Source removed from this project.");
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
