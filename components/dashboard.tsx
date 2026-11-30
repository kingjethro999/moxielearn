"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  LibraryBig,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  categories,
  collections,
  collectionFor,
  type ObservationSelection,
} from "@/lib/collections";
import { message, request } from "@/lib/client";
import type { Workspace } from "@/lib/types";
import { Dialog } from "./dialog";
import { SearchSelect } from "./search-select";
import { notify } from "./feedback";
import { ListSkeleton } from "./skeletons";
import { Explorer } from "./explorer";
import { DatasetPicker } from "./dataset-picker";
import { watchProjects } from "@/lib/project-updates";
import { Plate } from "./brand";

import { pathFor, paths, type ProjectPath } from "@/lib/paths";
type FormSpec = {
  file?: string;
  existing?: Workspace;
  purpose?: ProjectPath;
  observation?: ObservationSelection;
};
export function Dashboard() {
  const params = useSearchParams(),
    router = useRouter();
  const collection = params.get("view") === "collection";
  const [rows, setRows] = useState<Workspace[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  const [form, setForm] = useState<FormSpec | null>(() => {
    const dataset = collectionFor(params.get("new"));
    if (dataset) {
      const entity = params.get("entity");
      const indicator = params.get("indicator");
      const year = params.get("year");
      return {
        file: dataset.file,
        observation:
          entity && indicator && year && /^\d{4}$/.test(year)
            ? { file: dataset.file, entity, indicator, year: Number(year) }
            : undefined,
      };
    }
    const purpose = pathFor(params.get("path"));
    return purpose ? { purpose } : null;
  });
  const [remove, setRemove] = useState<Workspace | null>(null),
    [deleting, setDeleting] = useState(false),
    [deleteError, setDeleteError] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await request<{ workspaces: Workspace[] }>("/api/workspaces");
      setRows(r.workspaces);
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
    return watchProjects(load);
  }, [load]);
  function closeForm() {
    setForm(null);
    if (params.has("new") || params.has("path")) router.replace("/dashboard");
  }
  const filtered = rows.filter((r) =>
    (r.title + " " + r.category + " " + r.topic)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <div className="desk-grid">
      <aside className="rail">
        <nav aria-label="Desk navigation">
          <Link
            href="/dashboard"
            className={!collection ? "selected" : ""}
            aria-current={!collection ? "page" : undefined}
          >
            <BookOpen />
            My projects
          </Link>
          <Link
            href="/dashboard?view=collection"
            className={collection ? "selected" : ""}
            aria-current={collection ? "page" : undefined}
          >
            <LibraryBig />
            Data collection
          </Link>
          <Link href="/datasets" aria-label="Browse public datasets">
            <FileSpreadsheet aria-hidden /> Public datasets
          </Link>
        </nav>
      </aside>
      <main id="main" className="desk-main">
        {collection ? (
          <>
            <div className="page-title">
              <div>
                <h1>Data collection</h1>
                <p>
                  Explore published measurements and benchmark examples, then
                  take a dataset into a project.
                </p>
              </div>
            </div>
            <Explorer
              key={params.get("year") ?? "collection"}
              initialYear={Number(params.get("year")) || undefined}
              onStart={(file, observation) => setForm({ file, observation })}
            />
          </>
        ) : (
          <>
            <div className="page-title">
              <div>
                <h1>
                  My research desk<span>.</span>
                </h1>
                <p>
                  Your projects, their sources and the questions you’re working
                  through.
                </p>
              </div>
              <button className="action primary" onClick={() => setForm({})}>
                <Plus size={17} />
                New project
              </button>
            </div>
            <div className="desk-feature">
              <div>
                <small className="mono">
                  <FileSpreadsheet size={14} />
                  Public data library
                </small>
                <h2>
                  Which question will you
                  <br />
                  <em>investigate?</em>
                </h2>
                <Link href="/dashboard?view=collection" className="action pale">
                  Open the data collection <ArrowRight size={16} />
                </Link>
              </div>
              <Plate variant="sargassum" />
            </div>
            <section className="projects">
              <div className="section-head">
                <h2>
                  Projects <span className="count">{rows.length}</span>
                </h2>
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="Search projects"
                    type="search"
                    placeholder="Find a project"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              </div>
              {loading ? (
                <ListSkeleton label="Loading projects…" />
              ) : error ? (
                <div role="alert" className="quiet-block error">
                  {error}{" "}
                  <button className="link" onClick={load}>
                    Retry
                  </button>
                </div>
              ) : !filtered.length ? (
                <div className="empty-row">
                  <FolderOpen size={25} />
                  <div>
                    <h3>
                      {query
                        ? "No matching projects"
                        : "Your first project starts here"}
                    </h3>
                    <p>
                      {query
                        ? "Try a different title or topic."
                        : "Start with a question or pick a dataset from the collection."}
                    </p>
                  </div>
                  {!query && (
                    <button
                      className="icon-button"
                      aria-label="Create your first project"
                      onClick={() => setForm({})}
                    >
                      <Plus size={19} />
                    </button>
                  )}
                </div>
              ) : (
                <ul className="project-list">
                  {filtered.map((r) => (
                    <li key={r.id}>
                      <Link href={"/workspace/" + r.id}>
                        <span className="book-icon">
                          <BookOpen size={20} />
                        </span>
                        <span>
                          <strong>{r.title}</strong>
                          <small>
                            {r.category} ·{" "}
                            {new Date(r.updatedAt).toLocaleDateString(
                              undefined,
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </Link>
                      <button
                        className="icon-button"
                        aria-label={"Edit " + r.title}
                        onClick={() => setForm({ existing: r })}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button destructive"
                        aria-label={"Delete " + r.title}
                        onClick={() => {
                          setRemove(r);
                          setDeleteError("");
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
      {form && (
        <ProjectForm
          spec={form}
          onClose={closeForm}
          onDone={(ws, newProject) => {
            closeForm();
            if (newProject) router.push("/workspace/" + ws.id);
            else void load();
          }}
        />
      )}
      {remove && (
        <Dialog
          title="Delete project?"
          onClose={() => {
            if (!deleting) setRemove(null);
          }}
        >
          <p>
            Deleting “{remove.title}” removes its conversation, notes, saved
            sources and study sets.
          </p>
          {deleteError && (
            <p role="alert" className="error">
              {deleteError}
            </p>
          )}
          <div className="dialog-actions">
            <button
              className="action outline"
              onClick={() => setRemove(null)}
              disabled={deleting}
            >
              Keep project
            </button>
            <button
              className="action danger"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  await request("/api/workspaces/" + remove.id, "DELETE");
                  setRows((list) => list.filter((r) => r.id !== remove.id));
                  notify("Project deleted.");
                  setRemove(null);
                } catch (e) {
                  setDeleteError(message(e));
                  notify(message(e), "error");
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? "Deleting…" : "Delete project"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
const pathIcons = {
  study: GraduationCap,
  learn: Compass,
  research: FlaskConical,
} as const;
function ProjectForm({
  spec,
  onClose,
  onDone,
}: {
  spec: FormSpec;
  onClose: () => void;
  onDone: (row: Workspace, newProject: boolean) => void;
}) {
  const existing = spec.existing,
    starter = collectionFor(spec.file);
  const presetPath = spec.purpose ?? null;
  const [path, setPath] = useState<ProjectPath | null>(presetPath);
  const [step, setStep] = useState<"pick" | "form">(
    !existing && !starter && !presetPath ? "pick" : "form",
  );
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [title, setTitle] = useState(
      existing?.title ??
        starter?.field ??
        (presetPath ? paths[presetPath].title : ""),
    ),
    [description, setDescription] = useState(
      existing?.description ?? starter?.question ?? "",
    ),
    [category, setCategory] = useState(
      existing?.category ??
        (presetPath
          ? paths[presetPath].category
          : starter
            ? "Data analysis"
            : categories[0]),
    ),
    [file, setFile] = useState(existing?.activeDataset ?? starter?.file ?? "");
  const [files, setFiles] = useState<string[]>(starter ? [starter.file] : []),
    [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const observation =
    spec.observation &&
    (existing
      ? spec.observation.file === file
      : files.includes(spec.observation.file))
      ? spec.observation
      : undefined;
  function choosePath(next: ProjectPath | null) {
    setDir("fwd");
    setPath(next);
    if (next) {
      setTitle(paths[next].title);
      setCategory(paths[next].category);
    }
    setStep("form");
  }
  function backToPick() {
    setDir("back");
    setStep("pick");
  }
  const stepClass = "sheet-step " + (dir === "back" ? "back" : "fwd");
  return (
    <Dialog
      title={
        existing
          ? "Edit project"
          : step === "pick"
            ? "Start a notebook"
            : "New notebook"
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {step === "pick" ? (
        <div className={stepClass} key="pick">
          <p className="picker-intro">
            Choose how you want to work, or start with a blank page.
          </p>
          <div className="path-cards">
            {(Object.keys(paths) as ProjectPath[]).map((key) => {
              const p = paths[key],
                Icon = pathIcons[key];
              return (
                <button
                  key={key}
                  type="button"
                  className="path-card"
                  onClick={() => choosePath(key)}
                >
                  <span className="path-card-icon">
                    <Icon size={20} strokeWidth={1.6} />
                  </span>
                  <span className="path-card-copy">
                    <strong>{p.name}</strong>
                    <span>{p.task}</span>
                  </span>
                  <ArrowRight size={16} className="path-card-arrow" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="link picker-blank"
            onClick={() => choosePath(null)}
          >
            Start a blank notebook
          </button>
        </div>
      ) : (
        <div className={stepClass} key="form">
          {!existing && !starter && !presetPath && (
            <button
              type="button"
              className="link picker-back"
              onClick={backToPick}
            >
              <ArrowLeft size={14} /> Choose a different path
            </button>
          )}
          {path && (
            <p className="form-path-hint">
              <strong>{paths[path].name}</strong> — {paths[path].task}
            </p>
          )}
          <form
            className="stack-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim() || busy) return;
              setBusy(true);
              setError("");
              try {
                if (existing) {
                  const result = await request<{ workspace: Workspace }>(
                    "/api/workspaces/" + existing.id,
                    "PATCH",
                    {
                      title: title.trim(),
                      description,
                      category,
                      ...(file !== existing.activeDataset
                        ? { activeDataset: file || null }
                        : {}),
                      observation,
                    },
                  );
                  notify("Project updated.");
                  onDone(result.workspace, false);
                  return;
                }
                const result = await request<{ workspace: Workspace }>(
                  "/api/workspaces",
                  "POST",
                  {
                    title: title.trim(),
                    description,
                    category,
                    activeDataset: observation?.file ?? files[0] ?? null,
                    observation,
                  },
                );
                const failures: string[] = [];
                // Post in reverse so the first picked dataset stays active.
                for (const f of [...files].reverse()) {
                  try {
                    await request(
                      "/api/workspaces/" + result.workspace.id + "/datasets",
                      "POST",
                      { file: f },
                    );
                  } catch {
                    failures.push(collectionFor(f)?.title ?? f);
                  }
                }
                if (failures.length)
                  notify(
                    "Notebook created, but " +
                      failures.length +
                      " dataset" +
                      (failures.length > 1 ? "s" : "") +
                      " could not be added: " +
                      failures.join(", ") +
                      ".",
                    "error",
                  );
                else notify("Notebook created.");
                onDone(result.workspace, true);
              } catch (e) {
                setError(message(e));
                notify(message(e), "error");
                setBusy(false);
              }
            }}
          >
            <label>
              Project title
              <input
                required
                maxLength={200}
                autoFocus
                placeholder="e.g. School access in Nigeria"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              What are you investigating? <small>Optional</small>
              <textarea
                aria-label="What are you investigating?"
                rows={3}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write down the question you want to answer."
              />
            </label>
            <div className={"form-pair" + (existing ? "" : " single")}>
              <SearchSelect
                label="Project type"
                value={category}
                onChange={setCategory}
                options={[...new Set([category, ...categories])].map((c) => ({
                  value: c,
                  label: c,
                }))}
              />
              {existing && (
                <SearchSelect
                  label="Dataset"
                  value={file}
                  onChange={setFile}
                  options={[
                    { value: "", label: "No dataset" },
                    ...(existing.activeDataset?.startsWith("source:")
                      ? [
                          {
                            value: existing.activeDataset,
                            label: "Current project dataset",
                          },
                        ]
                      : []),
                    ...collections.map((c) => ({
                      value: c.file,
                      label: c.title,
                      detail: c.field,
                    })),
                  ]}
                />
              )}
            </div>
            {!existing && (
              <div className="form-datasets">
                <div className="form-datasets-bar">
                  <span className="form-datasets-label">
                    Datasets <small>optional</small>
                  </span>
                  <button
                    type="button"
                    className="small-action"
                    aria-expanded={pickerOpen}
                    onClick={() => setPickerOpen((o) => !o)}
                  >
                    {pickerOpen
                      ? "Done"
                      : files.length
                        ? "Edit selection"
                        : "Add datasets"}
                  </button>
                </div>
                {files.length > 0 && (
                  <div className="dataset-chips">
                    {files.slice(0, 6).map((f) => {
                      const item = collectionFor(f);
                      return (
                        <span key={f} className="dataset-chip">
                          {item?.title ?? f}
                          <button
                            type="button"
                            aria-label={"Remove " + (item?.title ?? f)}
                            onClick={() =>
                              setFiles((list) => list.filter((x) => x !== f))
                            }
                          >
                            <X size={12} />
                          </button>
                        </span>
                      );
                    })}
                    {files.length > 6 && (
                      <span className="dataset-chip-more">
                        +{files.length - 6} more
                      </span>
                    )}
                  </div>
                )}
                {pickerOpen && (
                  <DatasetPicker selected={files} onChange={setFiles} />
                )}
              </div>
            )}
            {observation && (
              <p className="form-observation">
                Your first field note will record the {observation.year} value
                for “{observation.indicator}” in {observation.entity}, with its
                source CSV.
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="action outline"
                onClick={onClose}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                disabled={busy || !title.trim()}
                className="action primary"
              >
                {busy
                  ? "Saving…"
                  : existing
                    ? "Save changes"
                    : "Start notebook"}
                <ArrowRight size={15} />
              </button>
            </div>
          </form>
        </div>
      )}
    </Dialog>
  );
}
