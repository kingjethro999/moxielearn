import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";
import { publicPage } from "./research-input";
import { MAX_FILE_BYTES, readPdfPages } from "../source-files";

const agentName = "MoxieLearnBot";
const robotsCache = new Map<
  string,
  { expires: number; rules: Promise<ReturnType<typeof robotsParser> | null> }
>();

// Pin the socket to a verified public address. Validate every redirect before
// opening another connection. The hostname still supplies Host and TLS SNI.
async function openPublic(
  address: string,
  signal: AbortSignal,
  checkRedirect?: (url: string) => Promise<void>,
) {
  let next = address;
  for (let redirects = 0; redirects <= 4; redirects++) {
    const clean = publicPage(next);
    if (!clean) throw Error("This address is not a public page");
    const url = new URL(clean);
    const records = await lookup(url.hostname, { all: true });
    signal.throwIfAborted();
    if (
      !records.length ||
      records.some((r) => ipaddr.process(r.address).range() !== "unicast")
    )
      throw Error("This address is not a public page");
    const record = records.find((r) => r.family === 4) ?? records[0];
    const transport = url.protocol === "https:" ? https : http;
    const response = await new Promise<http.IncomingMessage>(
      (resolve, reject) => {
        const req = transport.get(
          url,
          {
            signal,
            agent: false,
            family: record.family,
            lookup: (_name, _options, done) =>
              done(null, record.address, record.family),
            headers: { "User-Agent": agentName, "Accept-Encoding": "identity" },
          },
          resolve,
        );
        req.on("error", reject);
      },
    );
    const status = response.statusCode ?? 0;
    if (status < 300 || status >= 400 || !response.headers.location)
      return response;
    response.destroy();
    next = new URL(response.headers.location, url).href;
    if (!publicPage(next)) throw Error("This redirect is not a public page");
    await checkRedirect?.(next);
  }
  throw Error("Too many redirects");
}

async function body(response: http.IncomingMessage, limit: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    if (Number(response.headers["content-length"]) > limit)
      throw Error("Document too large");
    for await (const chunk of response) {
      size += chunk.length;
      if (size > limit) throw Error("Document too large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  } finally {
    response.destroy();
  }
}

export async function respectRobots(address: string, signal: AbortSignal) {
  const url = new URL("/robots.txt", address).href;
  let entry = robotsCache.get(url);
  if (!entry || entry.expires <= Date.now()) {
    if (robotsCache.size >= 512)
      robotsCache.delete(robotsCache.keys().next().value!);
    const rules = (async () => {
      // A caller's cancellation must not poison other requests for the origin.
      const res = await openPublic(url, AbortSignal.timeout(3500));
      if (res.statusCode !== 200) {
        res.destroy();
        return null;
      }
      return robotsParser(url, (await body(res, 512 * 1024)).toString("utf8"));
    })().catch(() => {
      robotsCache.delete(url);
      return null;
    });
    entry = { expires: Date.now() + 3600000, rules };
    robotsCache.set(url, entry);
  }
  const rules = await entry.rules;
  signal.throwIfAborted();
  if (rules?.isAllowed(address, agentName) === false)
    throw Error("robots.txt disallows reading this page");
}

export async function pdfText(bytes: Uint8Array, signal: AbortSignal) {
  signal.throwIfAborted();
  // Explicitly load the server worker so its relative import survives bundling.
  const [{ getDocument }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);
  const task = getDocument({
    data: Uint8Array.from(bytes),
    useWorkerFetch: false,
    useSystemFonts: true,
  });
  return readPdfPages(task, signal);
}

export async function readPublicPdf(url: string, signal: AbortSignal) {
  const response = await openPublic(url, signal, (next) =>
    respectRobots(next, signal),
  );
  if (
    response.statusCode !== 200 ||
    (!/application\/pdf/i.test(response.headers["content-type"] ?? "") &&
      !/\.pdf$/i.test(new URL(url).pathname))
  ) {
    response.destroy();
    throw Error("No PDF document");
  }
  const bytes = await body(response, MAX_FILE_BYTES);
  if (!bytes.subarray(0, 1024).includes(Buffer.from("%PDF-")))
    throw Error("No PDF document");
  return { title: url, content: await pdfText(bytes, signal), document: true };
}
