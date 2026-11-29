"use client";

import type { WorkspaceSource } from "./types";
import {
  MAX_SOURCE_TEXT,
  sourceFileError,
  sourceFileFormat,
} from "./source-files";

export type TransferProgress = {
  phase: "reading" | "uploading" | "saving";
  percent?: number;
};
type UploadResult = { source: WorkspaceSource; notice: string | null };

async function readText(file: File, signal: AbortSignal) {
  const kind = sourceFileFormat(file)?.kind;
  if (kind === "pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    signal.throwIfAborted();
    const task = pdf.getDocument({ data: await file.arrayBuffer() });
    const abort = () => {
      void task.destroy().catch(() => {});
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      signal.throwIfAborted();
      const document = await task.promise;
      let text = "";
      for (
        let i = 1;
        i <= Math.min(document.numPages, 60) && text.length < MAX_SOURCE_TEXT;
        i++
      ) {
        signal.throwIfAborted();
        const page = await document.getPage(i);
        const layer = await page.getTextContent();
        text +=
          layer.items.map((item) => ("str" in item ? item.str : "")).join(" ") +
          "\n";
      }
      return text.trim().slice(0, MAX_SOURCE_TEXT);
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Error && error.name === "PasswordException")
        throw Error("This PDF is password protected. Choose an unlocked copy.");
      throw Error(
        "Couldn’t read this PDF. Try opening it and saving a new copy.",
      );
    } finally {
      signal.removeEventListener("abort", abort);
      await task.destroy().catch(() => {});
    }
  }
  if (kind === "note")
    return (await file.slice(0, MAX_SOURCE_TEXT * 4).text()).slice(
      0,
      MAX_SOURCE_TEXT,
    );
  return null;
}

export async function uploadSource(
  workspaceId: string,
  file: File,
  uploadId: string,
  signal: AbortSignal,
  onProgress: (progress: TransferProgress) => void,
): Promise<UploadResult> {
  const problem = sourceFileError(file);
  if (problem) throw Error(problem);
  signal.throwIfAborted();
  onProgress({ phase: "reading" });
  const extracted = await readText(file, signal);
  signal.throwIfAborted();
  const form = new FormData();
  form.set("file", file);
  form.set("uploadId", uploadId);
  if (extracted !== null) form.set("content", extracted);

  return new Promise((resolve, reject) => {
    // XMLHttpRequest reports bytes transferred; fetch has no upload progress event.
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open("POST", "/api/workspaces/" + workspaceId + "/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      onProgress({
        phase: "uploading",
        percent: event.lengthComputable
          ? Math.round((event.loaded * 100) / event.total)
          : undefined,
      });
    };
    xhr.upload.onload = () => onProgress({ phase: "saving" });
    xhr.onload = () => {
      const data = xhr.response;
      if (
        xhr.status >= 200 &&
        xhr.status < 300 &&
        data?.source?.id === uploadId
      )
        resolve({ source: data.source, notice: data.notice ?? null });
      else
        reject(
          Error(
            data?.error ||
              (xhr.status === 413
                ? "This file exceeds the upload limit."
                : "Couldn’t save this file. Try again."),
          ),
        );
    };
    xhr.onerror = () =>
      reject(Error("Connection lost. Check your connection and retry."));
    xhr.onabort = () =>
      reject(
        signal.reason ?? new DOMException("Upload cancelled.", "AbortError"),
      );
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    onProgress({ phase: "uploading", percent: 0 });
    xhr.send(form);
  });
}
