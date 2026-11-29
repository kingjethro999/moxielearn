"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  ListChecks,
  Mail,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Card, cn } from "@/components/ui";
import { Markdown } from "@/components/markdown";
import { notify } from "@/components/feedback";
import { ListSkeleton } from "@/components/skeletons";
import { SearchSelect } from "@/components/search-select";
import { request, message } from "@/lib/client";
import { artifactText } from "@/lib/artifact";
import type { StudyArtifact, Workspace, FlashcardItem } from "@/lib/types";

const kinds = [
  { id: "flashcards", label: "Flashcards", icon: Layers },
  { id: "quiz", label: "Practice quiz", icon: ListChecks },
  { id: "guide", label: "Study guide", icon: FileText },
] as const;
export default function StudyTab({ workspace }: { workspace: Workspace }) {
  const url = "/api/workspaces/" + workspace.id + "/study",
    [rows, setRows] = useState<StudyArtifact[]>([]),
    [id, setId] = useState(""),
    [kind, setKind] = useState<StudyArtifact["kind"]>("flashcards"),
    [canEmail, setCanEmail] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await request<{
        artifacts: StudyArtifact[];
        canEmail: boolean;
      }>(url);
      setRows(r.artifacts);
      setCanEmail(r.canEmail);
      if (r.artifacts.length) setKind(r.artifacts[0].kind);
      setId(r.artifacts[0]?.id ?? "");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const matching = rows.filter((a) => a.kind === kind);
  const active = matching.find((a) => a.id === id) ?? matching[0];
  return (
    <section className="study-main">
      <p>Practice with the material you’ve collected in this notebook.</p>
      <div className="study-kinds">
        {kinds.map((k) => (
          <button
            key={k.id}
            aria-pressed={kind === k.id}
            disabled={busy || loading}
            onClick={() => setKind(k.id)}
          >
            <k.icon size={16} style={{ display: "inline", marginRight: 7 }} />
            {k.label}
          </button>
        ))}
      </div>
      <div className="section-head">
        <p>
          {kind === "flashcards"
            ? "Test your recall one card at a time."
            : kind === "quiz"
              ? "Answer multiple-choice questions and check the explanations."
              : "Bring the concepts and practice questions into one reading."}
        </p>
        <button
          className="action primary"
          disabled={busy || loading}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const { artifact } = await request<{ artifact: StudyArtifact }>(
                url,
                "POST",
                { kind },
              );
              setRows((v) => [artifact, ...v]);
              setId(artifact.id);
              notify(
                kind === "quiz"
                  ? "Practice quiz ready."
                  : kind === "guide"
                    ? "Study guide ready."
                    : "Flashcards ready.",
              );
            } catch (e) {
              setError(message(e));
              notify(message(e), "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Generating…"
            : "Generate " +
              (kind === "quiz"
                ? "quiz"
                : kind === "guide"
                  ? "guide"
                  : "flashcards")}
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <ListSkeleton label="Reading saved study sets…" />
      ) : active ? (
        <>
          <SearchSelect
            className="dataset-choice"
            label="Saved study sets"
            value={active.id}
            onChange={setId}
            options={matching.map((a) => ({
              value: a.id,
              label: a.title,
              detail: new Date(a.createdAt).toLocaleString(),
            }))}
          />
          <Artifact
            key={active.id}
            item={active}
            ws={workspace.id}
            canEmail={canEmail}
          />
        </>
      ) : (
        <div className="empty-row">
          <Layers size={25} />
          <div>
            <h3>
              {kind === "quiz"
                ? "No practice quiz yet"
                : kind === "guide"
                  ? "No study guide yet"
                  : "No flashcards yet"}
            </h3>
            <p>
              Attach a dataset, write a note or collect a source, then choose
              what to generate.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
function Artifact({
  item,
  ws,
  canEmail,
}: {
  item: StudyArtifact;
  ws: string;
  canEmail: boolean;
}) {
  const p = item.payload,
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false);
  function download() {
    const u = URL.createObjectURL(
      new Blob([artifactText(item)], { type: "text/markdown;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = u;
    a.download = item.title.replace(/[^a-z0-9-]/gi, "-").slice(0, 100) + ".md";
    a.click();
    notify("Markdown download started.");
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  return (
    <article>
      <div className="section-head">
        <h2>{item.title}</h2>
      </div>
      {p.kind === "flashcards" ? (
        <Flashcards cards={p.cards} />
      ) : p.kind === "quiz" ? (
        <Quiz questions={p.questions} />
      ) : (
        <Guide guide={p.guide} />
      )}
      <div className="evidence-actions">
        <button className="small-action" onClick={download}>
          <Download size={15} />
          Download Markdown
        </button>
        {canEmail && (
          <button
            className="small-action"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await request("/api/workspaces/" + ws + "/email", "POST", {
                  artifactId: item.id,
                });
                setEmail("Sent to your account email.");
                notify("Study set emailed.");
              } catch (e) {
                setEmail(message(e));
                notify(message(e), "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Mail size={15} />
            {busy ? "Sending…" : "Email me a copy"}
          </button>
        )}
      </div>
      {email && <p role="status">{email}</p>}
    </article>
  );
}
function Flashcards({ cards }: { cards: FlashcardItem[] }) {
  const [i, setI] = useState(0),
    [flipped, setFlipped] = useState(false);
  const card = cards[i];
  if (!card)
    return <p>This earlier set has no cards. Generate a new set above.</p>;
  function move(delta: number) {
    setI(i + delta);
    setFlipped(false);
  }
  return (
    <div>
      <button
        className="flash"
        aria-pressed={flipped}
        onClick={() => setFlipped(!flipped)}
      >
        <small>{flipped ? "Answer" : "Question"}</small>
        <strong>{flipped ? card.back : card.front}</strong>
        <small>
          <RotateCcw size={13} style={{ display: "inline", marginRight: 5 }} />
          {flipped ? "Show question" : "Reveal answer"}
        </small>
      </button>
      <div className="flash-controls">
        <button
          className="icon-button"
          disabled={!i}
          aria-label="Previous card"
          onClick={() => move(-1)}
        >
          <ArrowLeft size={15} />
        </button>
        <span>
          {i + 1} / {cards.length}
        </span>
        <button
          className="icon-button"
          disabled={i === cards.length - 1}
          aria-label="Next card"
          onClick={() => move(1)}
        >
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}

function Quiz({
  questions,
}: {
  questions: {
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const score = questions.filter(
    (q) => answers[q.id] === q.correctIndex,
  ).length;
  const answered = Object.keys(answers).length;

  return (
    <div className="space-y-5">
      <Card className="flex items-center justify-between px-4 py-3">
        <p className="text-sm text-ink-2">
          {answered}/{questions.length} answered
        </p>
        <p className="text-sm font-semibold text-ink">
          Score: {score}/{questions.length}
        </p>
      </Card>
      {questions.map((q, qi) => (
        <Card key={q.id} className="p-4">
          <p className="text-sm font-medium text-ink">
            <span className="mr-2 font-mono text-xs text-ink-3">{qi + 1}.</span>
            {q.question}
          </p>
          <div className="mt-3 space-y-1.5">
            {q.options.map((opt, oi) => {
              const chosen = answers[q.id] === oi;
              const isCorrect = q.correctIndex === oi;
              const revealed = answers[q.id] !== undefined;
              return (
                <button
                  key={oi}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                  disabled={revealed}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    revealed && isCorrect
                      ? "border-verified bg-verified-tint text-verified"
                      : revealed && chosen
                        ? "border-danger bg-red-50 text-danger"
                        : "border-line text-ink-2 hover:border-line-strong hover:bg-subtle",
                  )}
                >
                  {revealed && isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : revealed && chosen ? (
                    <XCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-[10px]">
                      {String.fromCharCode(65 + oi)}
                    </span>
                  )}
                  {opt}
                </button>
              );
            })}
          </div>
          {answers[q.id] !== undefined && (
            <p className="mt-3 rounded-lg bg-subtle px-3 py-2 text-xs text-ink-2">
              {q.explanation}
            </p>
          )}
        </Card>
      ))}
    </div>
  );
}

function Guide({
  guide,
}: {
  guide: {
    summary: string;
    keyConcepts: { term: string; definition: string }[];
    sections: { heading: string; bullets: string[] }[];
    practicePrompts: string[];
  };
}) {
  return (
    <div className="space-y-6">
      {guide.summary && (
        <Card className="p-5">
          <Markdown>{guide.summary}</Markdown>
        </Card>
      )}
      {guide.keyConcepts.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">Key concepts</h3>
          <Card className="divide-y divide-line">
            {guide.keyConcepts.map((c, i) => (
              <div key={i} className="px-5 py-3">
                <p className="text-sm font-medium text-ink">{c.term}</p>
                <p className="mt-0.5 text-sm text-ink-2">{c.definition}</p>
              </div>
            ))}
          </Card>
        </section>
      )}
      {guide.sections.map((s, i) => (
        <section key={i}>
          <h3 className="mb-2 text-sm font-semibold text-ink">{s.heading}</h3>
          <Card className="p-5">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
              {s.bullets.map((b, j) => (
                <li key={j}>{b}</li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
      {guide.practicePrompts.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">
            Practice prompts
          </h3>
          <Card className="divide-y divide-line">
            {guide.practicePrompts.map((p, i) => (
              <p key={i} className="px-5 py-3 text-sm text-ink-2">
                {p}
              </p>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
