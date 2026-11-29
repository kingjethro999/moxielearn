import type { CitationRef } from "../types";

// Some OpenAI-compatible models put their reasoning in a leading XML block
// inside content. Hold only a possible tag prefix until the final text begins.
export async function* finalAnswer(chunks: AsyncIterable<string>) {
  const tags = ["think", "thinking", "analysis", "reasoning"];
  let prefix = "",
    closing = "",
    visible = false;
  for await (const chunk of chunks) {
    if (visible) {
      yield chunk;
      continue;
    }
    prefix += chunk;
    if (!closing) {
      const start = prefix.trimStart().toLowerCase();
      const tag = tags.find((name) => start.startsWith("<" + name + ">"));
      if (!tag) {
        if (tags.some((name) => ("<" + name + ">").startsWith(start))) continue;
        visible = true;
        yield prefix;
        prefix = "";
        continue;
      }
      closing = "</" + tag + ">";
      prefix = prefix.trimStart().slice(tag.length + 2);
    }
    const end = prefix.toLowerCase().indexOf(closing);
    if (end < 0) {
      prefix = prefix.slice(1 - closing.length);
      continue;
    }
    visible = true;
    const remainder = prefix.slice(end + closing.length).trimStart();
    if (remainder) yield remainder;
    prefix = "";
  }
  if (!visible && !closing && prefix.trim()) yield prefix;
}

export function citedAnswer(text: string, candidates: CitationRef[]) {
  const available = new Set(candidates.map((ref) => ref.index));
  const used = new Set<number>();
  // Hosted providers emit both Markdown brackets and corner brackets. Keep
  // the IDs the provider actually cited, including grouped references.
  const markers =
    /(?:\[\s*(S\d+(?:\s*[,;]\s*S\d+)*)\s*\]|【\s*(S\d+(?:\s*[,;]\s*S\d+)*)\s*】)(?:\([^)\n]*\))?/gi;
  const content = text
    .replace(markers, (_match, square: string, corner: string) => {
      const ids = (square || corner).match(/\d+/g)!.map(Number);
      return [...new Set(ids)]
        .filter((id) => available.has(id))
        .map((id) => {
          used.add(id);
          return "[S" + id + "]";
        })
        .join(" ");
    })
    .replaceAll("\u0000", "");
  return {
    content,
    citations: candidates.filter((ref) => used.has(ref.index)),
  };
}
