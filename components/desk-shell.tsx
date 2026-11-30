"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  BookOpen,
  FileSpreadsheet,
  LibraryBig,
  LogIn,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  X,
} from "lucide-react";
import { message, request } from "@/lib/client";
import { Brand } from "./brand";
import { navigateWithNotice, notify } from "./feedback";

type Viewer = { kind: "guest" | "account"; name: string };
const DeskViewer = createContext<Viewer | null>(null);
export function DeskAccess({
  viewer,
  children,
}: {
  viewer: Viewer;
  children: ReactNode;
}) {
  return <DeskViewer value={viewer}>{children}</DeskViewer>;
}

function AccountControls() {
  const viewer = useContext(DeskViewer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!viewer) return null;
  const name = viewer.kind === "guest" ? "Guest notebook" : viewer.name;
  async function signOut() {
    setBusy(true);
    try {
      await request("/api/access", "POST", { action: "leave" });
      navigateWithNotice("Signed out.", "/auth", true);
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
      setBusy(false);
    }
  }
  return (
    <div className="account-area">
      <div className="reader" title={name}>
        <UserRound size={17} aria-hidden />
        <span className="reader-name">{name}</span>
      </div>
      {viewer.kind === "guest" ? (
        <Link
          className="account-action"
          href="/auth"
          aria-label="Sign in"
          title="Sign in"
        >
          <LogIn size={16} aria-hidden />
          <span>Sign in</span>
        </Link>
      ) : (
        <button
          className="account-action"
          disabled={busy}
          onClick={signOut}
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={16} aria-hidden />
          <span>{busy ? "Signing out…" : "Sign out"}</span>
        </button>
      )}
      {error && (
        <small className="error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

const deskLinks = [
  { href: "/dashboard", label: "My projects", icon: BookOpen },
  {
    href: "/dashboard?view=collection",
    label: "Data collection",
    icon: LibraryBig,
  },
  { href: "/datasets", label: "Public datasets", icon: FileSpreadsheet },
];

type ProjectNav = { title: string; section: string; links: ReactNode };

export function DeskShell({
  project,
  collection,
  conversation,
  children,
}: {
  project?: ProjectNav;
  collection?: boolean;
  conversation?: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  const drawerId = useId();

  function closeDrawer() {
    dialog.current?.close();
  }
  function openDrawer() {
    dialog.current?.showModal();
    setOpen(true);
  }
  useEffect(closeDrawer, [collection, project?.section]);
  useEffect(() => {
    if (!open) return;
    const desktop = matchMedia("(min-width: 721px)");
    const onResize = () => {
      if (desktop.matches) closeDrawer();
    };
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, [open]);

  const links = (
    <>
      {project && (
        <nav aria-label="Project sections">
          <strong className="rail-title" title={project.title}>
            {project.title}
          </strong>
          {project.links}
        </nav>
      )}
      <nav aria-label="Desk navigation">
        {deskLinks.map(({ href, label, icon: Icon }) => {
          const current =
            !project &&
            href === (collection ? "/dashboard?view=collection" : "/dashboard");
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              aria-current={current ? "page" : undefined}
              className={current ? "selected" : undefined}
            >
              <Icon aria-hidden />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
  return (
    <div className={"desk" + (conversation ? " desk-conversation" : "")}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="desk-bar">
        <button
          ref={toggle}
          type="button"
          className="nav-toggle"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={openDrawer}
        >
          <Menu size={22} aria-hidden />
        </button>
        {project ? (
          <div className="desk-location">
            <span title={project.title}>{project.title}</span>
            <h1>{project.section}</h1>
          </div>
        ) : (
          <Brand href="/dashboard" />
        )}
      </header>
      <div className={"desk-grid" + (collapsed ? " folded" : "")}>
        <aside className="rail desktop-rail" aria-label="Sidebar">
          <div className="rail-head">
            <Brand href="/dashboard" />
            <button
              ref={fold}
              className="rail-fold"
              type="button"
              aria-expanded={!collapsed}
              title={collapsed ? "Expand navigation" : "Collapse navigation"}
              aria-label={
                collapsed ? "Expand navigation" : "Collapse navigation"
              }
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
            </button>
          </div>
          {links}
          <AccountControls />
        </aside>
        {children}
      </div>
      <dialog
        ref={dialog}
        id={drawerId}
        className="nav-drawer"
        aria-label="Navigation"
        onClose={(event) => {
          if (event.currentTarget.open) return;
          setOpen(false);
          const opener = toggle.current?.getClientRects().length
            ? toggle.current
            : fold.current;
          opener?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if ((event.target as Element).closest("a")) closeDrawer();
          else if (event.target === event.currentTarget) {
            const rect = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < rect.left ||
              event.clientX >= rect.right ||
              event.clientY < rect.top ||
              event.clientY >= rect.bottom
            )
              closeDrawer();
          }
        }}
      >
        <div className="rail drawer-rail">
          <div className="rail-head">
            <Brand href="/dashboard" />
            <button
              className="nav-toggle"
              type="button"
              aria-label="Close navigation"
              onClick={closeDrawer}
              autoFocus
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          {links}
          <AccountControls />
        </div>
      </dialog>
    </div>
  );
}
