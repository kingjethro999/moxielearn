"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Plus, Table2 } from "lucide-react";
import { collections } from "@/lib/collections";
import { datasetMatches } from "@/lib/dataset-matches";
import { message, request } from "@/lib/client";
import type { ProjectDatasetList } from "@/lib/project-dataset-ref";
import type { Workspace } from "@/lib/types";
import { notify } from "../feedback";
import "./project-data.css";

export function DatasetSuggestions({
  workspace,
  question,
  previous,
  onChange,
}: {
  workspace: Workspace;
  question: string;
  previous: string;
  onChange: (workspace: Workspace) => void;
}) {
  const base = "/api/workspaces/" + workspace.id + "/datasets";
  const [catalog, setCatalog] = useState<ProjectDatasetList | null>(null);
  const [pending, setPending] = useState("");
  useEffect(() => {
    let mounted = true;
    request<ProjectDatasetList>(base)
      .then((result) => {
        if (mounted) setCatalog(result);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [base]);
  if (!catalog) return null;
  const options = datasetMatches(
    collections.filter((d) => catalog.available.includes(d.file)),
    question,
    previous,
    [workspace.title, workspace.topic, workspace.description].join(" "),
  );
  if (!options.length) return null;
  return (
    <aside
      className="dataset-matches"
      aria-label="Datasets matching your project goal"
    >
      <h3>
        <Table2 size={17} aria-hidden />
        Datasets matching your project goal
      </h3>
      <ul>
        {options.map((d) => {
          const added =
            workspace.activeDataset === d.file ||
            catalog.saved.some((s) => s.file === d.file);
          return (
            <li key={d.file}>
              <div>
                <Link
                  href={{ pathname: "/datasets", query: { file: d.file } }}
                  target="_blank"
                  rel="noreferrer"
                >
                  {d.title}
                </Link>
                <small>
                  {d.publisher} · {d.category}
                </small>
              </div>
              <button
                className="small-action"
                aria-label={(added ? "Added " : "Add ") + d.title}
                disabled={Boolean(pending) || added}
                onClick={async () => {
                  setPending(d.file);
                  try {
                    const r = await request<{
                      workspace: Workspace;
                      sourceId: string;
                    }>(base, "POST", { file: d.file });
                    onChange(r.workspace);
                    setCatalog(
                      (old) =>
                        old && {
                          ...old,
                          saved: [
                            ...old.saved,
                            {
                              id: r.sourceId,
                              title: d.title,
                              provider: d.publisher,
                              file: d.file,
                              sourceType: "dataset",
                            },
                          ],
                        },
                    );
                    notify(d.title + " added to your project.");
                  } catch (e) {
                    notify(message(e), "error");
                  } finally {
                    setPending("");
                  }
                }}
              >
                {added ? <Check size={15} /> : <Plus size={15} />}{" "}
                {added ? "Added" : pending === d.file ? "Adding…" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
