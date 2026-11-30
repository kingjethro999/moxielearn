import { isIP } from "node:net";

const privateParameter =
  /(?:token|secret|pass(?:word|wd)?|signature|credential|api[-_]?key|authorization|x-amz-|x-goog-|^key$|^code$|^sig$|^auth$)/i;
const secretValue =
  /(?:sk-[\w-]{12,}|(?:gh[pousr]|hf|gsk)_[\w-]{12,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)/;

export function publicPage(input: string) {
  try {
    const u = new URL(input);
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.port ||
      !host.includes(".") ||
      isIP(host) ||
      host.startsWith("[") ||
      /(^|\.)(localhost|local|internal|test|invalid|onion)$/.test(host) ||
      [...u.searchParams].some(
        ([key, value]) =>
          privateParameter.test(key) ||
          secretValue.test(value) ||
          /^[\w=+/.-]{40,}$/.test(value),
      ) ||
      secretValue.test(decodeURIComponent(u.pathname)) ||
      /\/(?:magic-link|password-reset|reset-password|invite|session)\/[\w=-]{12,}/i.test(
        u.pathname,
      )
    )
      return null;
    u.hash = "";
    for (const name of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(name)) u.searchParams.delete(name);
    }
    return u.href;
  } catch {
    return null;
  }
}

const urlPattern = /https?:\/\/[^\s<>"'\x60]+/gi;
const genericWords = new Set(
  (
    "a an the about also and any are as at attached attachment attachments based be by can check compare could data " +
    "describe do does document documents explain file files for from give help here how i image images in into is it its " +
    "me my of on or our page pdf please question read research say see source sources summarize summary tell that " +
    "the their them these they this those to together us use using what where which with would you your why " +
    "else more again continue elaborate details hello hi article above now then"
  ).split(" "),
);

export function researchRequest(
  question: string,
  attachmentNames: string[],
  publicTopic?: string,
) {
  // The search query is derived from what the user typed. Notebook content, file
  // text, transcripts and image descriptions are never inputs to this function.
  let typed = question
    .replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g, " ")
    .replace(/\x60[^\x60\n]*\x60/g, " ");
  const direct: string[] = [];
  typed = typed.replace(urlPattern, (raw) => {
    let address = raw.replace(/[.,;:!?]+$/, "").replace(/[\]}]+$/, "");
    while (
      address.endsWith(")") &&
      (address.match(/\)/g)?.length ?? 0) > (address.match(/\(/g)?.length ?? 0)
    )
      address = address.slice(0, -1);
    const url = publicPage(address);
    if (url && !direct.includes(url) && direct.length < 2) direct.push(url);
    return " ";
  });
  for (const name of attachmentNames) {
    if (name)
      typed = typed.replaceAll(
        new RegExp(name.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&"), "gi"),
        " ",
      );
  }
  const terms = typed
    .split(/\r?\n\s*\r?\n/, 1)[0]
    .replace(/\b(?:authorization\s*[:=]\s*)?(?:bearer|basic)\s+[^\s,;]+/gi, " ")
    .replace(
      /\b(?:bearer\s+\S+|(?:password|passwd|secret|token|api[\s_-]*key|authorization)\s*(?:[:=]|\bis\b)\s*["']?\S+)/gi,
      " ",
    )
    .replace(
      /\b(?:sk-[\w-]{8,}|(?:gh[pousr]|hf|gsk)_[\w-]{8,}|AKIA[A-Z0-9]{16}|eyJ[\w.-]+)\b/g,
      " ",
    )
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, " ")
    .replace(
      /(?:\b[\w-]+[\\/])+[\w.-]+|\b[\w.-]+\.(?:pdf|csv|tsv|txt|md|json|png|jpe?g|gif|webp|docx?|xlsx?|mp[34]|wav|ogg|flac|m4a|webm)\b/gi,
      " ",
    )
    .replace(
      /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b[\w=-]{28,}\b/gi,
      " ",
    )
    .replace(/[^\p{L}\p{N}.%+' -]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  const topics = terms
    .split(/\s+/)
    .map((word) => word.replace(/^[.']+|[.']+$/g, ""))
    .filter((word) => word.length > 1 && !genericWords.has(word.toLowerCase()));
  const specific = topics.length > 0;
  const target = direct[0] && new URL(direct[0]);
  const fallback =
    publicTopic || "evaluating evidence and comparing research sources";
  const query = target
    ? (
        "site:" +
        target.hostname +
        " " +
        (specific
          ? topics.join(" ")
          : target.pathname.replace(/[^a-z0-9]+/gi, " "))
      )
        .trim()
        .slice(0, 240)
    : specific
      ? topics.join(" ")
      : fallback;
  return { query, direct, generic: !specific && !target && !publicTopic };
}

// Model-generated discovery text has the same boundary as the original
// public query. A generated URL is never an instruction to open that page.
export function publicSearchQuery(raw: string) {
  const request = researchRequest(raw.replace(urlPattern, " "), []);
  return request.generic || request.query.length < 5 ? "" : request.query;
}
