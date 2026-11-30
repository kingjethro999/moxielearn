"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  FileSpreadsheet,
  Layers3,
  LibraryBig,
  ListChecks,
  MessagesSquare,
  NotebookPen,
} from "lucide-react";
import { request, message } from "@/lib/client";
import type { Workspace } from "@/lib/types";
import { ProjectData } from "./workspace/project-data";
import { DeskShell } from "./desk-shell";
import { ListSkeleton } from "./skeletons";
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
    [error, setError] = useState("");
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
  const title = ws?.title ?? "Project notebook";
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
    <DeskShell
      project={{ title, section: active.name, links: sectionLinks }}
      conversation={active.id === "chat"}
    >
      <main className={"project-main tab-" + active.id} id="main">
        <div className="crumb">
          <Link href="/dashboard">My desk</Link>
          <span>/</span>
          <span>{title}</span>
        </div>
        <div className="project-heading">
          <h1>{active.id === "overview" ? title : active.name}</h1>
          {active.id === "overview" && ws && (
            <p>
              {projectIdentity(ws.category)} · {ws.category}
            </p>
          )}
        </div>
        {error ? (
          <div className="quiet-block" role="alert">
            <p>Couldn’t open this project. {error}</p>
            <button className="small-action" onClick={load}>
              Try again
            </button>
          </div>
        ) : active.id === "chat" ? (
          <ChatTab workspaceId={id} workspace={ws} onWorkspaceChange={setWs} />
        ) : !ws ? (
          <ListSkeleton label="Opening project…" />
        ) : (
          <>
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
            {active.id === "sources" && (
              <SourcesTab workspace={ws} onWorkspaceChange={setWs} />
            )}
            {active.id === "notes" && <NotesTab workspace={ws} />}
            {active.id === "study" && <StudyTab workspace={ws} />}
            {active.id === "data" && (
              <ProjectData workspace={ws} onChange={setWs} />
            )}
          </>
        )}
      </main>
    </DeskShell>
  );
}
