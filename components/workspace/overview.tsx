"use client";
import { useState } from "react";
import { notify } from "../feedback";
import { ListChecks, RefreshCw } from "lucide-react";
import { request, message } from "@/lib/client";
import type { Workspace } from "@/lib/types";

export default function OverviewTab({
  workspace: ws,
  onWorkspaceChange,
}: {
  workspace: Workspace;
  onWorkspaceChange: (w: Workspace) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function draft() {
    setBusy(true);
    setError("");
    try {
      const r = await request<{ workspace: Workspace }>(
        "/api/workspaces/" + ws.id + "/ideate",
        "POST",
      );
      onWorkspaceChange(r.workspace);
      notify("Research plan saved.");
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
    } finally {
      setBusy(false);
    }
  }
  const plan = ws.outline;
  return (
    <section className="project-plan">
      {(ws.description || ws.topic) && (
        <div className="project-question">
          <span className="mono">Opening question</span>
          <p>{ws.description || ws.topic}</p>
        </div>
      )}
      <div className="section-head">
        <div>
          <h2>Research plan</h2>
          <p>
            {plan?.overview ||
              "Draft research questions and a method you can test using this project’s material."}
          </p>
        </div>
        <button
          className={"action " + (plan ? "outline" : "primary")}
          disabled={busy}
          onClick={draft}
        >
          {plan ? <RefreshCw size={15} /> : <ListChecks size={16} />}{" "}
          {busy ? "Drafting plan…" : plan ? "Regenerate" : "Draft a plan"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {plan && (
        <div className="outline-body">
          <section>
            <h3>Research questions</h3>
            <ol>
              {plan.researchQuestions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ol>
          </section>
          <section>
            <h3>Method</h3>
            <ol>
              {plan.methodology.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ol>
          </section>
          <section className="milestones">
            <h3>Milestones</h3>
            {plan.milestones.map((m) => (
              <label key={m.id}>
                <input
                  type="checkbox"
                  aria-label={m.title}
                  checked={m.done}
                  disabled={busy}
                  onChange={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      const r = await request<{ workspace: Workspace }>(
                        "/api/workspaces/" + ws.id,
                        "PATCH",
                        {
                          outline: {
                            ...plan,
                            milestones: plan.milestones.map((x) =>
                              x.id === m.id ? { ...x, done: !x.done } : x,
                            ),
                          },
                        },
                      );
                      onWorkspaceChange(r.workspace);
                      notify(
                        m.done ? "Milestone reopened." : "Milestone completed.",
                      );
                    } catch (e) {
                      setError(message(e));
                      notify(message(e), "error");
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <span>
                  <strong>{m.title}</strong>
                  <small>{m.detail}</small>
                </span>
              </label>
            ))}
          </section>
        </div>
      )}
    </section>
  );
}
