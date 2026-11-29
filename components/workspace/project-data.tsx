"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Download, Link2, Plus, Table2 } from "lucide-react";
import { collections, collectionFor } from "@/lib/collections";
import { message, request } from "@/lib/client";
import {
  projectSourceId,
  type ProjectDatasetList,
} from "@/lib/project-dataset-ref";
import type { TablePreview } from "@/lib/tabular-file";
import type { Workspace, WorkspaceSource } from "@/lib/types";
import { Explorer } from "../explorer";
import { SearchSelect } from "../search-select";
import { ListSkeleton } from "../skeletons";
import { Markdown } from "../markdown";
import { notify } from "../feedback";
import {
  AttachmentPicker,
  AttachmentPreviews,
  useSourceUploads,
} from "./chat-attachments";
import "./project-data.css";

function CustomDataset({
  base,
  sourceId,
  workspaceId,
}: {
  base: string;
  sourceId: string;
  workspaceId: string;
}) {
  const [source, setSource] = useState<WorkspaceSource | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    request<{ source: WorkspaceSource }>(
      base + "?" + new URLSearchParams({ sourceId }),
    )
      .then((r) => {
        if (mounted) setSource(r.source);
      })
      .catch((e) => {
        if (mounted) setError(message(e));
      });
    return () => {
      mounted = false;
    };
  }, [base, sourceId, attempt]);
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button
          className="link"
          onClick={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          Retry
        </button>
      </p>
    );
  if (!source) return <ListSkeleton label="Reading your dataset…" rows={3} />;
  const table = source.metadata.table as TablePreview | undefined;
  return (
    <article className="custom-dataset">
      <h2>{source.title}</h2>
      {table ? (
        <>
          <p>
            {table.totalRows.toLocaleString()} data rows ·{" "}
            {table.totalColumns.toLocaleString()} columns
          </p>
          <div
            className="dataset-table-scroll"
            role="region"
            aria-label="Dataset preview"
            tabIndex={0}
          >
            <table>
              <caption>
                First {table.rows.length} rows · {table.columns.length}{" "}
                displayed columns
              </caption>
              <thead>
                <tr>
                  {table.columns.map((col, i) => (
                    <th key={i} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((v, j) => (
                      <td key={j}>{v || "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <p className="meta">
            {source.provider} ·{" "}
            {source.metadata.access === "link"
              ? "Saved link"
              : source.sourceType === "csv"
                ? "Table excerpt"
                : "Dataset description"}
          </p>
          <div className="source-reading">
            <Markdown>{source.content || source.excerpt}</Markdown>
          </div>
        </>
      )}
      <div className="evidence-actions">
        {source.url && (
          <a
            className="small-action"
            href={source.url}
            target="_blank"
            rel="noreferrer"
          >
            Open publisher <ArrowUpRight size={14} />
          </a>
        )}
        {source.storageKey && (
          <a
            className="small-action"
            href={
              "/api/files?" + new URLSearchParams({ key: source.storageKey })
            }
          >
            <Download size={15} />
            Original file
          </a>
        )}
        <Link
          className="small-action"
          href={"/workspace/" + workspaceId + "?tab=chat"}
        >
          Discuss in conversation <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  );
}

export function ProjectData({
  workspace,
  onChange,
}: {
  workspace: Workspace;
  onChange: (ws: Workspace) => void;
}) {
  const base = "/api/workspaces/" + workspace.id + "/datasets";
  const [list, setList] = useState<ProjectDatasetList | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    request<ProjectDatasetList>(base)
      .then((result) => {
        if (current) setList(result);
      })
      .catch((e) => {
        if (current) setError(message(e));
      });
    return () => {
      current = false;
    };
  }, [base, revision]);
  async function apply(
    input:
      | { url: string }
      | { sourceId: string }
      | { file: string }
      | { clear: true },
  ) {
    setBusy(true);
    setError("");
    try {
      const r = await request<{ workspace: Workspace; notice?: string }>(
        base,
        "POST",
        input,
      );
      onChange(r.workspace);
      if ("url" in input) setUrl("");
      notify(
        r.notice ||
          ("clear" in input
            ? "Dataset detached."
            : "Dataset ready in this project."),
        r.notice ? "info" : "success",
      );
      setRevision((n) => n + 1);
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
    } finally {
      setBusy(false);
    }
  }
  const uploads = useSourceUploads(workspace.id, {
    purpose: "library",
    onSaved: (source) => {
      void apply({ sourceId: source.id });
    },
  });
  const disabled = busy || uploads.uploading;
  const custom = projectSourceId(workspace.activeDataset);
  const saved = list?.saved ?? [];
  const savedFiles = new Set(saved.map((s) => s.file));
  return (
    <section className="project-data">
      <div className="project-data-tools">
        {list && (
          <SearchSelect
            label="Project dataset"
            className="dataset-choice"
            value={workspace.activeDataset ?? ""}
            disabled={disabled}
            options={[
              { value: "", label: "Choose a dataset" },
              ...saved.map((s) => ({
                value: s.file ?? "source:" + s.id,
                label: s.title,
                detail: "In this project · " + s.provider,
              })),
              ...collections
                .filter(
                  (c) =>
                    list.available.includes(c.file) && !savedFiles.has(c.file),
                )
                .map((c) => ({
                  value: c.file,
                  label: c.title,
                  detail: c.category + " · " + c.publisher,
                })),
            ]}
            onChange={(value) => {
              const sourceId = projectSourceId(value);
              void apply(
                sourceId
                  ? { sourceId }
                  : value
                    ? { file: value }
                    : { clear: true },
              );
            }}
          />
        )}
        {!list && !error && <ListSkeleton label="Loading datasets…" rows={2} />}
        <details className="bring-data">
          <summary>
            <Plus size={16} />
            Add your own dataset
          </summary>
          <div className="dataset-import">
            <div>
              <strong>Upload a table</strong>
              <p>CSV or TSV, up to 20 MB. Your table stays in this project.</p>
            </div>
            <AttachmentPicker
              queue={uploads}
              label="Upload dataset"
              tablesOnly
              disabled={disabled}
            />
          </div>
          <AttachmentPreviews queue={uploads} />
          <form
            className="source-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!disabled && url.trim()) void apply({ url: url.trim() });
            }}
          >
            <label htmlFor="dataset-repo">
              Kaggle or Hugging Face dataset link
            </label>
            <div>
              <Link2 size={16} />
              <input
                type="url"
                id="dataset-repo"
                placeholder="Paste a dataset page URL"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
              <button
                className="action primary"
                disabled={disabled || !url.trim()}
              >
                {busy ? "Saving…" : "Save link"}
              </button>
            </div>
            <small>
              Save the publisher’s description. Upload a CSV to work with its
              rows.
            </small>
          </form>
        </details>
        {error && (
          <p role="alert" className="error">
            {error}{" "}
            {!list && (
              <button
                className="link"
                onClick={() => {
                  setError("");
                  setRevision((n) => n + 1);
                }}
              >
                Retry
              </button>
            )}
          </p>
        )}
      </div>
      {custom ? (
        <CustomDataset
          key={custom}
          workspaceId={workspace.id}
          base={base}
          sourceId={custom}
        />
      ) : collectionFor(workspace.activeDataset) ? (
        <Explorer
          key={workspace.activeDataset}
          file={workspace.activeDataset!}
          workspaceId={workspace.id}
        />
      ) : (
        <div className="quiet-block data-empty">
          <Table2 size={22} />
          <p>
            Select a public series, upload a table or add a dataset link to
            begin.
          </p>
        </div>
      )}
    </section>
  );
}
