"use client";
import { useState } from "react";
import { notify, navigateWithNotice } from "./feedback";
import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { Brand } from "./brand";
import { message, request } from "@/lib/client";
export function DeskHeader({
  kind,
  name,
}: {
  kind: "guest" | "account";
  name: string;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <header className="desk-head">
      <Brand href="/dashboard" />
      <span className="head-rule" />
      <Link href="/dashboard" className="desk-home">
        My desk
      </Link>
      <div className="account-area">
        {kind === "guest" ? (
          <>
            <span className="reader">
              <UserRound size={15} />
              Guest notebook
            </span>
            <Link className="small-action" href="/auth">
              Sign in
            </Link>
          </>
        ) : (
          <>
            <span className="reader">
              <UserRound size={15} />
              <span className="reader-name" title={name}>
                {name}
              </span>
            </span>
            <button
              className="small-action"
              disabled={busy}
              aria-label="Sign out"
              onClick={async () => {
                setBusy(true);
                try {
                  await request("/api/access", "POST", { action: "leave" });
                  navigateWithNotice("Signed out.", "/auth", true);
                } catch (e) {
                  setError(message(e));
                  notify(message(e), "error");
                  setBusy(false);
                }
              }}
            >
              <LogOut size={14} />
              Sign out
            </button>
          </>
        )}
        {error && (
          <small className="error" role="alert">
            {error}
          </small>
        )}
      </div>
    </header>
  );
}
