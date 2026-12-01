import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Brand, Plate } from "@/components/brand";
const HF = "https://huggingface.co/KingJet999";
const MODELS = [
  {
    name: "Moxie0.2",
    badge: "14B · preview",
    id: "KingJet999/Moxie0.2-14B-T4-preview",
    summary:
      "Our newest checkpoint: a Qwen3-14B fine-tune for research and development, released as a Q4_K_M GGUF. This is a preview — the stable 14B release is still in training.",
  },
  {
    name: "Moxie0.1",
    badge: "7B",
    id: "KingJet999/Moxie0.1",
    summary:
      "Fine-tune of Qwen2.5-Coder-7B-Instruct for research and development, released as a Q4_K_M GGUF.",
  },
];
const repoUrl = (id: string) => `${HF}/${id}`;
export const metadata = {
  title: "Moxie research model for learners",
  description:
    "Meet Moxie 0.2, a 14B research and development model in preview, and Moxie 0.1, our open 7B GGUF release. Downloadable weights that run locally with Ollama.",
  keywords: [
    "open source LLM",
    "research model",
    "GGUF",
    "Ollama",
    "Qwen fine-tune",
    "AI for learning",
  ],
  alternates: { canonical: "/model" },
};
async function modelInfo(id: string) {
  "use cache";
  try {
    const key = process.env.HF_TOKEN;
    const response = await fetch(
      `https://huggingface.co/api/models/${id}`,
      {
        headers: key ? { Authorization: "Bearer " + key } : {},
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return null;
    const card = (await response.json()) as {
      siblings?: { rfilename: string }[];
      downloads?: number;
      likes?: number;
    };
    const gguf = card.siblings?.find((f) => f.rfilename.endsWith(".gguf"));
    return {
      file: gguf?.rfilename ?? null,
      downloads: card.downloads ?? 0,
      likes: card.likes ?? 0,
    };
  } catch {
    return null;
  }
}
async function ModelList() {
  const infos = await Promise.all(MODELS.map((m) => modelInfo(m.id)));
  return (
    <ul className="model-list">
      {MODELS.map((model, i) => {
        const info = infos[i];
        return (
          <li key={model.id}>
            <div className="model-list-head">
              <strong>{model.name}</strong>
              <span className="model-badge">{model.badge}</span>
              {info && info.downloads > 0 ? (
                <span className="model-stats">
                  {info.downloads} downloads last month
                </span>
              ) : null}
            </div>
            <p>{model.summary}</p>
            <p className="model-file">
              <a href={repoUrl(model.id)} target="_blank" rel="noreferrer">
                Model card <ArrowUpRight size={14} />
              </a>
              {info?.file ? (
                <a
                  href={
                    repoUrl(model.id) +
                    "/blob/main/" +
                    encodeURIComponent(info.file)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  GGUF file <ArrowUpRight size={14} />
                </a>
              ) : null}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
export default function ModelPage() {
  return (
    <div className="public-page">
      <header className="site-head">
        <Brand />
        <Link className="small-action" href="/auth">
          Open notebook <ArrowRight size={14} />
        </Link>
      </header>
      <main className="access-grid model-page">
        <div>
          <h1>
            Our research <em>model.</em>
          </h1>
          <p>
            Moxie models are fine-tunes of open Qwen checkpoints for research
            and development, released as Q4_K_M GGUFs. You can download the
            weights and run them with Ollama.
          </p>
          <p>
            Moxie Learn uses hosted providers for the hackathon. Each
            conversation shows which provider answered. Moxie0.2 14B is
            available as a preview while the stable release continues.
          </p>
          <a
            className="action primary"
            href={repoUrl(MODELS[0].id)}
            target="_blank"
            rel="noreferrer"
          >
            Read the 0.2 preview card <ArrowUpRight size={15} />
          </a>
          <Suspense fallback={null}>
            <ModelList />
          </Suspense>
        </div>
        <Plate variant="rhodomenia" />
      </main>
    </div>
  );
}
