"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  Layers3,
  LibraryBig,
  ListChecks,
  MessagesSquare,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { collections, collectionFor } from "@/lib/collections";
import { request, message } from "@/lib/client";
import type { Workspace } from "@/lib/types";
import { Explorer } from "./explorer";
import { SearchSelect } from "./search-select";
import { DeskSkeleton } from "./skeletons";
import { notify } from "./feedback";
import ChatTab from "./workspace/chat";
import SourcesTab from "./workspace/sources";
import NotesTab from "./workspace/notes";
import StudyTab from "./workspace/study";
import OverviewTab from "./workspace/overview";

import { projectIdentity } from "@/lib/paths";

const sections = [
  { id: "overview", name: "Project plan", icon: ListChecks },
  { id: "chat", name: "Conversation", icon: MessagesSquare },
  { id: "sources", name: "Source library", icon: LibraryBig },
  { id: "notes", name: "Field notes", icon: NotebookPen },
  { id: "data", name: "Data explorer", icon: FileSpreadsheet },
  { id: "study", name: "Study room", icon: Layers3 },
];
export function Notebook() {
  const { id } = useParams<{ id: string }>();
  return <ProjectNotebook key={id} id={id} />;
}
function ProjectNotebook({ id }: { id: string }) {
  const params = useSearchParams();
  const active =
    sections.find((s) => s.id === params.get("tab")) ?? sections[0];
  const [ws, setWs] = useState<Workspace | null>(null),
    [error, setError] = useState(""),
    [collapsed, setCollapsed] = useState(false),
    [saving, setSaving] = useState(false),
    [datasetError, setDatasetError] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await request<{ workspace: Workspace }>(
        "/api/workspaces/" + id,
      );
      setWs(r.workspace);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }, [id]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const route = (tab: string) => "/workspace/" + id + "?tab=" + tab;
  if (error)
    return (
      <main className="missing" id="main">
        <h1>Couldn’t open this project.</h1>
        <p role="alert">{error}</p>
        <button className="action outline" onClick={load}>
          Try again
        </button>
        <Link href="/dashboard" className="link">
          Back to my desk
        </Link>
      </main>
    );
  if (!ws) return <DeskSkeleton label="Opening project…" />;
  return (
    <div className={"desk-grid project-grid " + (collapsed ? "folded" : "")}>
      <aside className="rail">
        <Link href="/dashboard" className="rail-back">
          <ArrowLeft size={15} />
          My projects
        </Link>
        <div className="rail-title">
          <BookOpen size={19} />
          <strong>{ws.title}</strong>
        </div>
        <nav aria-label="Project sections">
          {sections.map(({ id: tab, name, icon: Icon }) => (
            <Link
              key={tab}
              href={route(tab)}
              className={tab === active.id ? "selected" : ""}
              aria-current={tab === active.id ? "page" : undefined}
              title={name}
            >
              <Icon />
              <span>{name}</span>
            </Link>
          ))}
        </nav>
        <button
          className="rail-fold"
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
          <span>Collapse</span>
        </button>
      </aside>
      <main className={"project-main tab-" + active.id} id="main">
        <div className="crumb">
          <Link href="/dashboard">My desk</Link>
          <span>/</span>
          <span>{ws.title}</span>
        </div>
        <div className="project-heading">
          <h1>{active.id === "overview" ? ws.title : active.name}</h1>
          {active.id === "overview" && (
            <p>
              {projectIdentity(ws.category)} · {ws.category}
            </p>
          )}
        </div>
        {active.id === "overview" && (
          <>
            <OverviewTab workspace={ws} onWorkspaceChange={setWs} />
            <div className="overview-links">
              <Link href={route("chat")}>
                <MessagesSquare size={21} />
                <span>Talk through the project</span>
                <ArrowRight size={16} />
              </Link>
              <Link href={route(ws.activeDataset ? "data" : "sources")}>
                <LibraryBig size={21} />
                <span>
                  {ws.activeDataset
                    ? "Inspect your dataset"
                    : "Collect a source"}
                </span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </>
        )}
        {active.id === "chat" && <ChatTab workspace={ws} />}
        {active.id === "sources" && <SourcesTab workspace={ws} />}
        {active.id === "notes" && <NotesTab workspace={ws} />}
        {active.id === "study" && <StudyTab workspace={ws} />}
        {active.id === "data" && (
          <>
            <SearchSelect
              className="dataset-choice"
              label="Project dataset"
              options={[
                { value: "", label: "Choose a dataset" },
                ...collections.map((c) => ({
                  value: c.file,
                  label: c.title,
                  detail: c.field,
                })),
              ]}
              value={ws.activeDataset ?? ""}
              disabled={saving}
              onChange={async (value) => {
                setSaving(true);
                setDatasetError("");
                try {
                  const r = await request<{ workspace: Workspace }>(
                    "/api/workspaces/" + id,
                    "PATCH",
                    { activeDataset: value || null },
                  );
                  setWs(r.workspace);
                  notify(
                    value ? "Project dataset updated." : "Dataset detached.",
                  );
                  setError("");
                } catch (e) {
                  setDatasetError(message(e));
                  notify(message(e), "error");
                } finally {
                  setSaving(false);
                }
              }}
            />
            {saving && <small role="status">Saving…</small>}
            {datasetError && (
              <p className="error" role="alert">
                {datasetError}
              </p>
            )}
            {collectionFor(ws.activeDataset) ? (
              <Explorer
                key={ws.activeDataset}
                file={ws.activeDataset!}
                workspaceId={id}
              />
            ) : (
              <p className="quiet-block">
                Choose a dataset to compare observations and save findings to
                your notes.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
