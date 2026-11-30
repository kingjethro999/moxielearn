"use client";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  ListTree,
  LoaderCircle,
} from "lucide-react";
import type { ActivityStep, RunStatus } from "@/lib/types";

function elapsed(start: string, end: string | undefined, now: number) {
  const seconds = Math.max(
    0,
    ((end ? Date.parse(end) : now) - Date.parse(start)) / 1000,
  );
  return seconds < 1 ? "<1s" : Math.round(seconds) + "s";
}
export function ResearchActivity({
  steps,
  status,
}: {
  steps: ActivityStep[];
  status: RunStatus | null;
}) {
  const running = status === "running";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  const current = steps.findLast((step) => step.status === "running");
  const finish = steps
    .map((s) => s.finishedAt || s.startedAt)
    .sort()
    .at(-1);
  const latest = current ?? steps.at(-1);
  const partial = steps.filter(
    (step) => step.status === "partial" || step.status === "error",
  ).length;
  const caption = running
    ? (latest?.label ?? "Connecting…")
    : status === "failed"
      ? "Interrupted"
      : steps.length +
        " steps" +
        (partial ? " · " + partial + " incomplete" : "");
  return (
    <details className="research-activity">
      <summary>
        <ListTree size={16} aria-hidden />
        <strong>Research activity</strong>
        <span className="activity-caption" role="status" aria-atomic="true">
          {caption}
        </span>
        {steps[0] && (
          <time>
            {elapsed(steps[0].startedAt, running ? undefined : finish, now)}
          </time>
        )}
        <ChevronDown className="activity-chevron" size={15} aria-hidden />
      </summary>
      {steps.length ? (
        <ol>
          {steps.map((step) => {
            const Icon =
              step.status === "running"
                ? LoaderCircle
                : step.status === "completed"
                  ? Check
                  : CircleAlert;
            return (
              <li key={step.id} data-state={step.status}>
                <Icon
                  size={14}
                  className={step.status === "running" ? "spin" : ""}
                  aria-hidden
                />
                <div>
                  <strong>{step.label}</strong>
                  <span className="sr-only"> · {step.status}</span>
                  {step.detail && <p>{step.detail}</p>}
                  {(step.url || step.provider) && (
                    <small>
                      {step.url ? (
                        <a href={step.url} target="_blank" rel="noreferrer">
                          {step.provider || "Source page"}
                          <ArrowUpRight size={11} />
                        </a>
                      ) : (
                        step.provider
                      )}
                    </small>
                  )}
                </div>
                <time>
                  {elapsed(
                    step.startedAt,
                    step.finishedAt ?? (!running ? finish : undefined),
                    now,
                  )}
                </time>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="activity-awaiting">
          Waiting for the first update from the server.
        </p>
      )}
    </details>
  );
}
