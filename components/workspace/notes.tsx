"use client";
import { useEffect, useState } from "react";
import { NotebookPen, Plus, Save, Trash2 } from "lucide-react";
import { Markdown } from "../markdown";
import { Dialog } from "../dialog";
import { notify } from "../feedback";
import { ListSkeleton } from "../skeletons";
import { request, message } from "@/lib/client";
import type { Workspace, WorkspaceNote } from "@/lib/types";

type Draft = { id: string | null; title: string; content: string };
export default function NotesTab({ workspace }: { workspace: Workspace }) {
  const url = "/api/workspaces/" + workspace.id + "/notes",
    key = "moxie-note:" + workspace.id;
  const [rows, setRows] = useState<WorkspaceNote[]>([]),
    [draft, setDraft] = useState<Draft | null>(null),
    [loading, setLoading] = useState(true),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(false),
    [error, setError] = useState(""),
    [removing, setRemoving] = useState(false),
    [nextNote, setNextNote] = useState<Draft | null>(null),
    [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    request<{ notes: WorkspaceNote[] }>(url)
      .then(({ notes }) => {
        if (!active) return;
        setRows(notes);
        let restored: Draft | null = null;
        try {
          const raw = sessionStorage.getItem(key);
          if (raw) restored = JSON.parse(raw);
        } catch {
          restored = null;
        }
        if (
          restored &&
          (!restored.id || notes.some((n) => n.id === restored.id))
        ) {
          setDraft(restored);
          setDirty(true);
        } else setDraft(notes[0] ?? null);
        setError("");
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [url, key, reload]);
  function clearDraft() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      setError("This tab could not clear its local draft.");
    }
  }
  function change(d: Draft) {
    setDraft(d);
    setDirty(true);
    try {
      sessionStorage.setItem(key, JSON.stringify(d));
    } catch {
      setError(
        "This browser cannot keep a draft. Use Save note before leaving the page.",
      );
    }
  }
  function select(d: Draft) {
    if (dirty) {
      setNextNote(d);
      return;
    }
    openNote(d);
  }
  function openNote(d: Draft) {
    clearDraft();
    setDirty(false);
    setPreview(false);
    setDraft(d);
  }
  async function save() {
    if (!draft?.title.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const { note } = await request<{ note: WorkspaceNote }>(
        url + (draft.id ? "/" + draft.id : ""),
        draft.id ? "PATCH" : "POST",
        { title: draft.title.trim(), content: draft.content },
      );
      setRows((v) => [note, ...v.filter((n) => n.id !== note.id)]);
      setDraft(note);
      notify("Field note saved.");
      setDirty(false);
      clearDraft();
    } catch (e) {
      notify(message(e), "error");
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="notes-panel">
      <div className="section-head">
        <p>Keep observations, quotes and drafts with your project.</p>
        <button
          className="action outline"
          onClick={() => select({ id: null, title: "", content: "" })}
          disabled={busy || loading}
        >
          <Plus size={16} />
          New note
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          <button className="link" onClick={() => setReload(reload + 1)}>
            Reload
          </button>
        </p>
      )}
      {loading ? (
        <ListSkeleton label="Reading notes…" />
      ) : (
        <div className="notes-grid">
          <nav aria-label="Saved notes">
            {rows.map((n) => (
              <button
                key={n.id}
                onClick={() => select(n)}
                disabled={busy}
                aria-current={draft?.id === n.id ? "page" : undefined}
              >
                <NotebookPen size={15} />
                <span>{n.title}</span>
              </button>
            ))}
            {!rows.length && <small>No saved notes yet.</small>}
          </nav>
          {draft ? (
            <div className="note-editor">
              <label>
                Note title
                <input
                  maxLength={300}
                  placeholder="Untitled note"
                  value={draft.title}
                  disabled={busy}
                  onChange={(e) => change({ ...draft, title: e.target.value })}
                />
              </label>
              <div className="section-head">
                <label htmlFor="note-body">Note text</label>
                <button
                  type="button"
                  className="link"
                  aria-pressed={preview}
                  onClick={() => setPreview(!preview)}
                >
                  {preview ? "Edit Markdown" : "Preview Markdown"}
                </button>
              </div>
              {preview ? (
                <div className="note-preview">
                  <Markdown>{draft.content || "Your note is empty."}</Markdown>
                </div>
              ) : (
                <textarea
                  id="note-body"
                  rows={10}
                  maxLength={50000}
                  value={draft.content}
                  disabled={busy}
                  placeholder="Write down what you found…"
                  onChange={(e) =>
                    change({ ...draft, content: e.target.value })
                  }
                />
              )}
              <div className="editor-foot">
                <button
                  className="action primary"
                  disabled={
                    busy || !draft.title.trim() || (!dirty && Boolean(draft.id))
                  }
                  onClick={save}
                >
                  <Save size={15} />
                  {busy ? "Working…" : "Save note"}
                </button>
                <small role="status">
                  {dirty ? "Unsaved changes" : draft.id ? "Saved" : ""}
                </small>
                {draft.id && (
                  <button
                    className="icon-button destructive"
                    aria-label="Delete note"
                    disabled={busy}
                    onClick={() => setRemoving(true)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="blank-page">
              <NotebookPen size={27} />
              <h2>A page for your findings</h2>
              <p>
                Write a note here, or save a response from the conversation.
              </p>
            </div>
          )}
        </div>
      )}
      {nextNote && (
        <Dialog title="Discard this draft?" onClose={() => setNextNote(null)}>
          <p>Your unsaved edits will be lost if you open another note.</p>
          <div className="dialog-actions">
            <button
              className="action outline"
              onClick={() => setNextNote(null)}
            >
              Keep editing
            </button>
            <button
              className="action danger"
              onClick={() => {
                openNote(nextNote);
                setNextNote(null);
              }}
            >
              Discard edits
            </button>
          </div>
        </Dialog>
      )}
      {removing && draft?.id && (
        <Dialog
          title="Delete note?"
          onClose={() => {
            if (!busy) setRemoving(false);
          }}
        >
          <p>Remove “{draft.title}” from this notebook?</p>
          <div className="dialog-actions">
            <button
              className="action outline"
              disabled={busy}
              onClick={() => setRemoving(false)}
            >
              Keep note
            </button>
            <button
              className="action danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await request(url + "/" + draft.id, "DELETE");
                  const next = rows.filter((n) => n.id !== draft.id);
                  setRows(next);
                  setDraft(next[0] ?? null);
                  setDirty(false);
                  clearDraft();
                  setRemoving(false);
                  notify("Field note deleted.");
                } catch (e) {
                  setError(message(e));
                  notify(message(e), "error");
                  setRemoving(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete note
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
