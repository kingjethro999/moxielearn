import type { PDFDocumentLoadingTask } from "pdfjs-dist";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_SOURCE_TEXT = 60_000;
export const MAX_ATTACHMENTS = 10;

type Kind = "pdf" | "csv" | "note" | "image" | "audio";
type Format = {
  kind: Kind;
  mime: string;
  extensions: string[];
  aliases?: string[];
};

const formats: Format[] = [
  { kind: "pdf", mime: "application/pdf", extensions: ["pdf"] },
  { kind: "csv", mime: "text/csv", extensions: ["csv"] },
  { kind: "csv", mime: "text/tab-separated-values", extensions: ["tsv"] },
  { kind: "note", mime: "text/plain", extensions: ["txt"] },
  { kind: "note", mime: "text/markdown", extensions: ["md", "markdown"] },
  { kind: "note", mime: "application/json", extensions: ["json"] },
  { kind: "image", mime: "image/png", extensions: ["png"] },
  { kind: "image", mime: "image/jpeg", extensions: ["jpg", "jpeg"] },
  { kind: "image", mime: "image/webp", extensions: ["webp"] },
  { kind: "image", mime: "image/gif", extensions: ["gif"] },
  {
    kind: "audio",
    mime: "audio/mpeg",
    extensions: ["mp3"],
    aliases: ["audio/mp3"],
  },
  {
    kind: "audio",
    mime: "audio/wav",
    extensions: ["wav"],
    aliases: ["audio/x-wav", "audio/wave", "audio/vnd.wave"],
  },
  {
    kind: "audio",
    mime: "audio/mp4",
    extensions: ["m4a"],
    aliases: ["audio/x-m4a"],
  },
  { kind: "audio", mime: "audio/webm", extensions: ["webm"] },
  { kind: "audio", mime: "audio/ogg", extensions: ["ogg", "oga", "opus"] },
  {
    kind: "audio",
    mime: "audio/flac",
    extensions: ["flac"],
    aliases: ["audio/x-flac"],
  },
];

export const SOURCE_FILE_ACCEPT = formats
  .flatMap((format) => [
    ...format.extensions.map((ext) => "." + ext),
    format.mime,
  ])
  .join(",");

export function sourceFileFormat(file: Pick<File, "name" | "type">) {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const mime = file.type.toLowerCase().split(";")[0].trim();
  if (mime.startsWith("video/")) return undefined;
  return (
    formats.find((f) => f.extensions.includes(extension ?? "")) ??
    formats.find(
      (f) =>
        (!extension || f.kind === "image" || f.kind === "audio") &&
        (f.mime === mime || f.aliases?.includes(mime)),
    )
  );
}

export function sourceFileError(file: Pick<File, "name" | "type" | "size">) {
  if (!file.size) return "This file is empty. Choose a file with content.";
  if (file.size > MAX_FILE_BYTES) return "This file exceeds the 20 MB limit.";
  if (!sourceFileFormat(file))
    return "Unsupported file type. Choose a PDF, CSV, text, image or audio file.";
  return null;
}

export async function readPdfPages(
  task: PDFDocumentLoadingTask,
  signal: AbortSignal,
) {
  const abort = () => {
    void task.destroy().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    const doc = await task.promise;
    const pages: string[] = [];
    let length = 0;
    for (
      let i = 1;
      i <= Math.min(doc.numPages, 60) && length < MAX_SOURCE_TEXT;
      i++
    ) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const text = items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      pages.push(text);
      length += text.length;
      page.cleanup();
    }
    return pages.join("\n").trim().slice(0, MAX_SOURCE_TEXT);
  } finally {
    signal.removeEventListener("abort", abort);
    await task.destroy().catch(() => {});
  }
}
