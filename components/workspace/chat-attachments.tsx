"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  Paperclip,
  RotateCcw,
  X,
} from "lucide-react";
import { Dialog } from "@/components/dialog";
import { notify } from "@/components/feedback";
import { message } from "@/lib/client";
import {
  MAX_ATTACHMENTS,
  SOURCE_FILE_ACCEPT,
  sourceFileError,
  sourceFileFormat,
} from "@/lib/source-files";
import { uploadSource, type TransferProgress } from "@/lib/source-upload";
import type { WorkspaceSource } from "@/lib/types";
import "./chat-attachments.css";

type Phase =
  | TransferProgress["phase"]
  | "queued"
  | "analyzing"
  | "transcribing"
  | "ready"
  | "failed";
type Attachment = {
  id: string;
  workspaceId: string;
  file: File;
  phase: Phase;
  percent?: number;
  source?: WorkspaceSource;
  previewUrl?: string;
  error?: string;
  notice?: string | null;
  retryable?: boolean;
};
type UploadOptions = {
  purpose?: "chat" | "library";
  onSaved?: (source: WorkspaceSource) => void;
};

async function readMedia(
  workspaceId: string,
  source: WorkspaceSource,
  signal: AbortSignal,
) {
  const image = source.sourceType === "image";
  const response = await fetch(
    "/api/workspaces/" + workspaceId + (image ? "/analyze" : "/transcribe"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceId: source.id }),
      signal,
    },
  );
  const data = await response.json().catch(() => ({}));
  const content = image ? data.analysis : data.transcript;
  if (!response.ok || typeof content !== "string" || !content.trim())
    throw Error(
      data.error ||
        "Couldn’t read this file. Its original is in your source library.",
    );
  return { ...source, content, excerpt: content.slice(0, 500) };
}

export function useSourceUploads(
  workspaceId: string,
  { purpose = "chat", onSaved }: UploadOptions = {},
) {
  const [snapshot, setSnapshot] = useState<Attachment[]>([]);
  const pickerId = useId();
  const catalog = useRef<Attachment[]>([]);
  const jobs = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const active = jobs.current;
    return () => {
      active.forEach((controller) => controller.abort());
      active.clear();
      for (const item of catalog.current)
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      catalog.current = [];
    };
  }, [workspaceId]);

  function publish(next: Attachment[]) {
    catalog.current = next;
    setSnapshot(next);
  }
  function update(id: string, changes: Partial<Attachment>) {
    publish(
      catalog.current.map((item) =>
        item.id === id ? { ...item, ...changes } : item,
      ),
    );
  }
  function remove(ids: string[]) {
    const removed = catalog.current.filter((item) => ids.includes(item.id));
    publish(catalog.current.filter((item) => !ids.includes(item.id)));
    for (const item of removed) {
      jobs.current.get(item.id)?.abort();
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
  }

  async function prepare(item: Attachment, signal: AbortSignal) {
    try {
      let source = item.source;
      if (!source) {
        const result = await uploadSource(
          workspaceId,
          item.file,
          item.id,
          signal,
          (progress) => {
            if (!signal.aborted) update(item.id, progress);
          },
        );
        signal.throwIfAborted();
        source = result.source;
        update(item.id, { source, notice: result.notice });
        if (result.notice) notify(source.title + " · " + result.notice, "info");
        if (purpose === "library") {
          onSaved?.(source);
          if (!result.notice) notify(source.title + " added to your sources.");
          remove([item.id]);
          return;
        }
      }
      if (
        !source.content.trim() &&
        ["image", "audio"].includes(source.sourceType)
      ) {
        update(item.id, {
          phase: source.sourceType === "image" ? "analyzing" : "transcribing",
        });
        source = await readMedia(workspaceId, source, signal);
      }
      signal.throwIfAborted();
      if (!source.content.trim()) {
        const error =
          source.sourceType === "pdf"
            ? "No selectable text. Attach page images to read this PDF in chat."
            : "No readable text. Choose a file with content.";
        update(item.id, { phase: "failed", retryable: false, error });
        notify(item.file.name + " · " + error, "error");
        return;
      }
      update(item.id, { source, phase: "ready" });
    } catch (error) {
      if (signal.aborted) return;
      const reason = message(error);
      update(item.id, { phase: "failed", error: reason, retryable: true });
      notify(item.file.name + " · " + reason, "error");
    }
  }

  function startQueued() {
    // Bound concurrent PDF parsing, file transfer and media requests on smaller devices.
    while (jobs.current.size < 2) {
      const next = catalog.current.find(
        (item) =>
          item.workspaceId === workspaceId &&
          item.phase === "queued" &&
          !jobs.current.has(item.id),
      );
      if (!next) return;
      const controller = new AbortController();
      jobs.current.set(next.id, controller);
      void prepare(next, controller.signal).finally(() => {
        jobs.current.delete(next.id);
        startQueued();
      });
    }
  }

  function addFiles(files: FileList) {
    const signature = (file: File) =>
      [file.name, file.size, file.lastModified].join("\0");
    const seen = new Set(catalog.current.map((item) => signature(item.file)));
    const unique = Array.from(files).filter((file) => {
      const key = signature(file);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!unique.length) {
      if (files.length)
        notify("This selection is already in the upload list.", "info");
      return;
    }
    const capacity = MAX_ATTACHMENTS - catalog.current.length;
    const selected = unique.slice(0, capacity);
    if (selected.length < unique.length)
      notify(
        "Up to 10 files at a time. " +
          (unique.length - selected.length) +
          " left out of this selection.",
        "info",
      );
    const added = selected.map((file): Attachment => {
      const error = sourceFileError(file);
      const kind = sourceFileFormat(file)?.kind;
      return {
        id: crypto.randomUUID(),
        workspaceId,
        file,
        previewUrl:
          !error && (kind === "image" || kind === "audio")
            ? URL.createObjectURL(file)
            : undefined,
        phase: error ? "failed" : "queued",
        error: error ?? undefined,
        retryable: false,
      };
    });
    publish([...catalog.current, ...added]);
    startQueued();
  }

  function retry(id: string) {
    const item = catalog.current.find(
      (file) => file.id === id && file.phase === "failed" && file.retryable,
    );
    if (!item) return;
    update(id, { phase: "queued", percent: undefined, error: undefined });
    startQueued();
  }
  const items = snapshot.filter((item) => item.workspaceId === workspaceId);
  return {
    pickerId,
    items,
    ready: items.flatMap((item) =>
      item.phase === "ready" && item.source ? [item.source] : [],
    ),
    uploading: items.some(
      (item) => item.phase !== "ready" && item.phase !== "failed",
    ),
    hasErrors: items.some((item) => item.phase === "failed"),
    addFiles,
    retry,
    remove: (id: string) => remove([id]),
    clearSent: (ids: string[]) =>
      remove(
        catalog.current
          .filter(
            (item) =>
              item.phase === "ready" &&
              item.source &&
              ids.includes(item.source.id),
          )
          .map((item) => item.id),
      ),
  };
}

export { useSourceUploads as useChatAttachments };
type Queue = ReturnType<typeof useSourceUploads>;
type QueueProps = { queue: Queue; disabled?: boolean };

export function AttachmentPicker({
  queue,
  disabled,
  label = "Attach files",
  tablesOnly = false,
}: QueueProps & { label?: string; tablesOnly?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const description = useId();
  return (
    <>
      <button
        id={queue.pickerId}
        aria-label={label}
        type="button"
        className="small-action"
        disabled={disabled || queue.items.length >= MAX_ATTACHMENTS}
        aria-describedby={description}
        title={
          tablesOnly
            ? "Choose a CSV or TSV up to 20 MB"
            : "Attach up to 10 files, 20 MB each"
        }
        onClick={() => input.current?.click()}
      >
        <Paperclip size={16} aria-hidden />
        <span>{label}</span>
      </button>
      <span className="sr-only" id={description}>
        {tablesOnly
          ? "Choose one CSV or TSV, up to 20 MB."
          : "Choose up to 10 files, 20 MB each. PDF, CSV, text, image or audio."}
        Uploaded files are saved to this project’s source library.
      </span>
      <input
        type="file"
        ref={input}
        hidden
        multiple={!tablesOnly}
        aria-label={label}
        accept={tablesOnly ? ".csv,.tsv" : SOURCE_FILE_ACCEPT}
        onChange={(event) => {
          const files = event.target.files;
          if (
            files?.length &&
            tablesOnly &&
            sourceFileFormat(files[0])?.kind !== "csv"
          )
            notify("Choose a CSV or TSV dataset.", "error");
          else if (files) queue.addFiles(files);
          event.target.value = "";
        }}
      />
    </>
  );
}

const phaseNames: Record<Phase, string> = {
  queued: "Queued",
  reading: "Reading file",
  uploading: "Uploading",
  saving: "Saving to library",
  analyzing: "Reading image",
  transcribing: "Transcribing audio",
  ready: "Ready",
  failed: "Needs attention",
};
function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function AttachmentPreviews({ queue, disabled }: QueueProps) {
  const [previewId, setPreviewId] = useState("");
  const preview = queue.items.find((item) => item.id === previewId);
  if (!queue.items.length) return null;
  return (
    <>
      <ul className="attachment-list" aria-label="Selected files">
        {queue.items.map((item) => {
          const kind = sourceFileFormat(item.file)?.kind;
          const Icon =
            kind === "csv"
              ? FileSpreadsheet
              : kind === "audio"
                ? FileAudio
                : kind === "image"
                  ? FileImage
                  : FileText;
          return (
            <li
              key={item.id}
              className="attachment-card"
              data-failed={item.phase === "failed"}
            >
              <button
                type="button"
                className="attachment-preview"
                aria-label={"Preview " + item.file.name}
                aria-describedby={
                  item.id +
                  "-status" +
                  (item.error ? " " + item.id + "-problem" : "")
                }
                title={item.file.name}
                onClick={() => setPreviewId(item.id)}
              >
                {kind === "image" && item.previewUrl ? (
                  <Image
                    src={item.previewUrl}
                    alt=""
                    width={36}
                    height={36}
                    unoptimized
                    className="attachment-thumb"
                  />
                ) : (
                  <span className="attachment-icon">
                    <Icon size={18} aria-hidden />
                  </span>
                )}
                <span className="attachment-details">
                  <strong>{item.file.name}</strong>
                  <small id={item.id + "-status"}>
                    {fileSize(item.file.size)} ·{" "}
                    <span role="status">{phaseNames[item.phase]}</span>
                    {item.phase === "uploading" && item.percent !== undefined
                      ? " " + item.percent + "%"
                      : ""}
                  </small>
                </span>
              </button>
              <button
                type="button"
                aria-label={"Remove " + item.file.name}
                title="Remove from selection"
                className="attachment-remove"
                disabled={disabled}
                onClick={(event) => {
                  const button = event.currentTarget;
                  const row = button.closest("li");
                  const neighbor =
                    row?.nextElementSibling ?? row?.previousElementSibling;
                  const restoreFocus =
                    event.detail === 0 || button === document.activeElement;
                  queue.remove(item.id);
                  if (restoreFocus)
                    requestAnimationFrame(() => {
                      const next = neighbor?.querySelector<HTMLButtonElement>(
                        ".attachment-preview",
                      );
                      (next?.isConnected
                        ? next
                        : document.getElementById(queue.pickerId)
                      )?.focus();
                    });
                }}
              >
                <X size={14} aria-hidden />
              </button>
              {item.phase === "uploading" && (
                <progress
                  className="attachment-progress"
                  max={100}
                  value={item.percent}
                  aria-label={"Upload progress for " + item.file.name}
                />
              )}
              {item.error && (
                <div className="attachment-problem">
                  <span id={item.id + "-problem"}>{item.error}</span>
                  {item.retryable && (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={"Retry " + item.file.name}
                      onClick={() => queue.retry(item.id)}
                    >
                      <RotateCcw size={12} aria-hidden />
                      Retry
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {preview &&
        createPortal(
          <Dialog title={preview.file.name} onClose={() => setPreviewId("")}>
            <div className="attachment-inspector">
              {preview.previewUrl &&
                sourceFileFormat(preview.file)?.kind === "image" && (
                  <Image
                    src={preview.previewUrl}
                    alt={preview.file.name}
                    width={640}
                    height={400}
                    unoptimized
                  />
                )}
              {preview.previewUrl &&
                sourceFileFormat(preview.file)?.kind === "audio" && (
                  <audio
                    controls
                    preload="metadata"
                    src={preview.previewUrl}
                    aria-label={preview.file.name}
                  />
                )}
              <p className="meta">
                {fileSize(preview.file.size)} · {phaseNames[preview.phase]}
              </p>
              {preview.error && <p className="error">{preview.error}</p>}
              {preview.notice && <p>{preview.notice}</p>}
              {preview.source?.content && (
                <pre>{preview.source.content.slice(0, 6000)}</pre>
              )}
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
