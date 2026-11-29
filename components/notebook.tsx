"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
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
import { request, message } from "@/lib/client";
import type { Workspace } from "@/lib/types";
import { ProjectData } from "./workspace/project-data";
import { MobileNavMenu } from "./mobile-nav-menu";
import { DeskSkeleton } from "./skeletons";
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
    [collapsed, setCollapsed] = useState(false);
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
  const sectionLinks = sections.map(({ id: tab, name, icon: Icon }) => (
    <Link
      key={tab}
      href={route(tab)}
      className={tab === active.id ? "selected" : ""}
      aria-current={tab === active.id ? "page" : undefined}
      aria-label={name}
      title={name}
    >
      <Icon aria-hidden />
      <span>{name}</span>
    </Link>
  ));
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
        <nav className="desktop-sections" aria-label="Project sections">
          {sectionLinks}
        </nav>
        <MobileNavMenu
          className="project-menu"
          label="Project sections"
          trigger={
            <>
              Project sections <ChevronDown size={16} aria-hidden />
            </>
          }
        >
          <nav aria-label="Project sections">{sectionLinks}</nav>
        </MobileNavMenu>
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
        {active.id === "chat" && (
          <ChatTab workspace={ws} onWorkspaceChange={setWs} />
        )}
        {active.id === "sources" && (
          <SourcesTab workspace={ws} onWorkspaceChange={setWs} />
        )}
        {active.id === "notes" && <NotesTab workspace={ws} />}
        {active.id === "study" && <StudyTab workspace={ws} />}
        {active.id === "data" && (
          <ProjectData workspace={ws} onChange={setWs} />
        )}
      </main>
    </div>
  );
}
