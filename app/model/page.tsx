import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Brand, Plate } from "@/components/brand";
const hub = "https://huggingface.co/KingJet999/Moxie0.1";
export const metadata = {
  title: "Moxie research model for learners",
  description:
    "Meet Moxie 0.1, an open research and development model for students and learners. Fine-tuned for research tasks and released as a downloadable GGUF that runs locally with Ollama.",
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
async function filename() {
  "use cache";
  try {
    const key = process.env.HF_TOKEN;
    const response = await fetch(
      "https://huggingface.co/api/models/KingJet999/Moxie0.1",
      {
        headers: key ? { Authorization: "Bearer " + key } : {},
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return null;
    const card = (await response.json()) as {
      siblings?: { rfilename: string }[];
    };
    const gguf = card.siblings?.find((f) => f.rfilename.endsWith(".gguf"));
    return gguf?.rfilename ?? null;
  } catch {
    return null;
  }
}
async function Files() {
  const file = await filename();
  return file ? (
    <p className="model-file">
      <a href={hub + "/blob/main/" + encodeURIComponent(file)}>
        View the GGUF file <ArrowUpRight size={14} />
      </a>
    </p>
  ) : null;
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
            Moxie 0.1 is a fine-tune of Qwen2.5-Coder-7B-Instruct for research
            and development, released as a Q4_K_M GGUF. You can download the
            weights and run them with Ollama.
          </p>
          <p>
            Moxie Learn uses hosted providers for the hackathon. Each
            conversation shows which provider answered. Moxie 0.2 14B is still
            in development.
          </p>
          <a
            className="action primary"
            href={hub}
            target="_blank"
            rel="noreferrer"
          >
            Read the model card <ArrowUpRight size={15} />
          </a>
          <Suspense fallback={null}>
            <Files />
          </Suspense>
        </div>
        <Plate variant="rhodomenia" />
      </main>
    </div>
  );
}
