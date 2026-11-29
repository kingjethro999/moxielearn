import "server-only";
import { finalAnswer } from "./assistant-output";
/**
 * Moxie model router.
 *
 * Moxie 0.1 is our custom Qwen2.5-Coder fine-tune for research & development,
 * published as GGUF on Hugging Face (KingJet999/Moxie0.1). We do not have GPU
 * infrastructure to self-host it during the hackathon, so live inference routes
 * through the provisioned provider APIs with automatic fallback:
 *
 *   1. Groq        — GROQ_MODEL (openai/gpt-oss-120b): fast chat default
 *   2. Gemini      — GEMINI_MODEL (gemini-2.5-flash): long-context synthesis
 *   3. NVIDIA NIM  — NVIDIA_MODEL: deep reasoning fallback
 *   4. Neon AI GW  — OpenAI-compatible gateway fallback
 *
 * Set MOXIE_SELF_HOSTED_URL to an OpenAI-compatible endpoint (e.g. Ollama
 * serving the GGUF) to plug the real Moxie weights in with zero refactoring.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface StreamMeta {
  provider: string;
  model: string;
  fellBack?: boolean;
}

export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "meta"; meta: StreamMeta }
  | { type: "error"; message: string };

const GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const NVIDIA_MODEL =
  process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3.5-super-vl-120b-a12b";
const SELF_HOSTED_URL = process.env.MOXIE_SELF_HOSTED_URL;
const SELF_HOSTED_MODEL = process.env.MOXIE_SELF_HOSTED_MODEL ?? "moxie0.1";

function has(key: string) {
  return Boolean(process.env[key]);
}

interface StreamOptions {
  maxTokens?: number;
  signal?: AbortSignal;
}

interface Provider {
  name: string;
  model: string;
  stream(
    messages: ChatMessage[],
    opts?: StreamOptions,
  ): AsyncGenerator<string, void, void>;
}

async function* groqStream(messages: ChatMessage[], opts?: StreamOptions) {
  const { default: Groq } = await import("groq-sdk");
  const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
    timeout: 30000,
    maxRetries: 0,
  });
  const res = await groq.chat.completions.create(
    {
      model: GROQ_MODEL,
      messages,
      stream: true,
      temperature: 0.6,
      max_tokens: opts?.maxTokens ?? 4096,
    },
    { signal: opts?.signal },
  );
  for await (const chunk of res) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield text;
  }
}

async function* geminiStream(messages: ChatMessage[], opts?: StreamOptions) {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 30000 },
  });
  const system = messages.find((m) => m.role === "system")?.content;
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: m.content }],
    }));
  const res = await ai.models.generateContentStream({
    model: GEMINI_MODEL,
    contents,
    config: {
      systemInstruction: system,
      abortSignal: opts?.signal,
      temperature: 0.6,
      maxOutputTokens: opts?.maxTokens ?? 4096,
    },
  });
  for await (const chunk of res) {
    const text = chunk.text;
    if (text) yield text;
  }
}

async function* openAiCompatStream(
  baseURL: string,
  apiKey: string | undefined,
  model: string,
  messages: ChatMessage[],
  opts?: StreamOptions,
) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({
    apiKey: apiKey || "local",
    baseURL,
    timeout: 40000,
    maxRetries: 0,
  });
  const res = await client.chat.completions.create(
    {
      model,
      messages,
      stream: true,
      temperature: 0.6,
      max_tokens: opts?.maxTokens ?? 4096,
    },
    { signal: opts?.signal },
  );
  for await (const chunk of res) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield text;
  }
}

function providers(): Provider[] {
  const list: Provider[] = [];
  if (SELF_HOSTED_URL) {
    list.push({
      name: "moxie-self-hosted",
      model: SELF_HOSTED_MODEL,
      stream: (m, o) =>
        openAiCompatStream(
          SELF_HOSTED_URL,
          process.env.MOXIE_SELF_HOSTED_API_KEY,
          SELF_HOSTED_MODEL,
          m,
          o,
        ),
    });
  }
  if (has("GROQ_API_KEY")) {
    list.push({ name: "groq", model: GROQ_MODEL, stream: groqStream });
  }
  if (has("GEMINI_API_KEY")) {
    list.push({ name: "gemini", model: GEMINI_MODEL, stream: geminiStream });
  }
  if (has("NVIDIA_API_KEY") && process.env.NVIDIA_BASE_URL) {
    list.push({
      name: "nvidia",
      model: NVIDIA_MODEL,
      stream: (m, o) =>
        openAiCompatStream(
          process.env.NVIDIA_BASE_URL!,
          process.env.NVIDIA_API_KEY,
          NVIDIA_MODEL,
          m,
          o,
        ),
    });
  }
  if (has("NEON_AI_GATEWAY_TOKEN") && process.env.NEON_AI_GATEWAY_BASE_URL) {
    list.push({
      name: "neon-ai-gateway",
      model: process.env.NEON_AI_GATEWAY_MODEL ?? "gpt-5-mini",
      stream: (m, o) =>
        openAiCompatStream(
          process.env.NEON_AI_GATEWAY_BASE_URL!.replace(/\/v1\/?$|\/$/, "") +
            "/v1",
          process.env.NEON_AI_GATEWAY_TOKEN,
          process.env.NEON_AI_GATEWAY_MODEL ?? "gpt-5-mini",
          m,
          o,
        ),
    });
  }
  return list;
}

/**
 * Stream a chat reply, falling back across providers on failure.
 * Yields delta events, then exactly one meta event, or an error event.
 */
export async function* streamMoxieReply(
  messages: ChatMessage[],
  opts?: StreamOptions,
): AsyncGenerator<StreamEvent, void, void> {
  const chain = providers();
  if (chain.length === 0) {
    yield {
      type: "error",
      message:
        "No AI provider is configured. Set GROQ_API_KEY, GEMINI_API_KEY, or NVIDIA_API_KEY in .env.",
    };
    return;
  }

  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    const gen = finalAnswer(p.stream(messages, opts));
    let yielded = false;
    try {
      for await (const text of gen) {
        yielded = true;
        yield { type: "delta", text };
      }
      if (!yielded) throw Error("Empty reply");
      yield {
        type: "meta",
        meta: { provider: p.name, model: p.model, fellBack: i > 0 },
      };
      return;
    } catch {
      if (opts?.signal?.aborted) {
        yield {
          type: "error",
          message: "The answer timed out. You can retry this turn.",
        };
        return;
      }
      // If we already streamed partial output, don't silently restart mid-answer.
      if (yielded) {
        yield {
          type: "error",
          message: "The reply was interrupted. Please try again.",
        };
        return;
      }
      console.warn("[moxie] provider unavailable:", p.name);
    }
  }
  yield {
    type: "error",
    message:
      "The configured AI providers are unavailable. Your notebook is saved. Try again shortly.",
  };
}

/** Non-streaming completion used for structured generation (outline, study artifacts). */
export async function completeMoxie(
  messages: ChatMessage[],
  opts: {
    maxTokens?: number;
    prefer?: string;
    validate?: (text: string) => unknown;
  } = {},
): Promise<{ text: string; provider: string; model: string }> {
  const chain = providers();
  if (chain.length === 0) throw new Error("No AI provider configured");

  if (opts.prefer && !SELF_HOSTED_URL)
    chain.sort(
      (a, b) => Number(b.name === opts.prefer) - Number(a.name === opts.prefer),
    );
  for (const p of chain) {
    try {
      // Reuse the streaming generator and concatenate — providers already
      // validated, keeps a single code path.
      let text = "";
      for await (const t of p.stream(messages, opts)) text += t;
      if (!text.trim()) throw Error("Empty draft");
      opts.validate?.(text);
      return { text, provider: p.name, model: p.model };
    } catch {
      console.warn("[moxie] provider unavailable:", p.name);
    }
  }
  throw new Error(
    "The configured providers could not produce a complete draft. Try again.",
  );
}
