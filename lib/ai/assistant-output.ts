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
  const content = text
    .replace(/\[S(\d+)\](?:\([^)\n]*\))?/g, (_match, digits: string) => {
      const index = Number(digits);
      if (!available.has(index)) return "";
      used.add(index);
      return "[S" + index + "]";
    })
    .replaceAll("\u0000", "");
  return {
    content,
    citations: candidates.filter((ref) => used.has(ref.index)),
  };
}
