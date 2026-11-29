"use client";
import { useState } from "react";
import { notify, notifyAfterNavigation } from "./feedback";
import { ArrowRight, Loader2 } from "lucide-react";
import { request, message } from "@/lib/client";

export function GuestEntry({
  label = "Try as a guest",
  href = "/dashboard",
  primary = false,
  action = "guest",
}: {
  label?: string;
  href?: string;
  primary?: boolean;
  action?: "guest" | "claim";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="entry-wrap">
      <button
        type="button"
        className={primary ? "action primary" : "action text-action"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await request("/api/access", "POST", { action });
            notifyAfterNavigation(
              action === "claim"
                ? "Projects linked to your account."
                : "Your research desk is ready.",
            );
            window.location.assign(href);
          } catch (e) {
            setError(message(e));
            notify(message(e), "error");
            setBusy(false);
          }
        }}
      >
        {label}
        {busy ? (
          <Loader2 size={16} className="spin" />
        ) : (
          <ArrowRight size={16} />
        )}
      </button>
      {error && (
        <small role="alert" className="error">
          {error}
        </small>
      )}
    </span>
  );
}
