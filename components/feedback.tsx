"use client";
import { useEffect, useState } from "react";
import { Check, CircleAlert, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
type Toast = { id: string; text: string; kind: Kind };
const channel = "moxie:notice";
const flashKey = "moxie:next-notice";
export function notify(text: string, kind: Kind = "success") {
  window.dispatchEvent(
    new CustomEvent<Toast>(channel, {
      detail: { id: crypto.randomUUID(), text, kind },
    }),
  );
}
export function navigateWithNotice(
  text: string,
  href: string,
  replace = false,
) {
  document.documentElement.dataset.navigating = "true";
  try {
    sessionStorage.setItem(
      flashKey,
      JSON.stringify({
        text,
        path: new URL(href, location.href).pathname,
        time: Date.now(),
      }),
    );
  } catch {
    notify(text);
  }
  // End the previous authentication session's cached layout on this navigation.
  if (replace) window.location.replace(href);
  else window.location.assign(href);
}
export function Feedback() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const receive = (event: Event) => {
      const item = (event as CustomEvent<Toast>).detail;
      setItems((list) =>
        [...list.filter((old) => old.text !== item.text), item].slice(-3),
      );
    };
    window.addEventListener(channel, receive);
    try {
      const pending = JSON.parse(sessionStorage.getItem(flashKey) || "null");
      sessionStorage.removeItem(flashKey);
      if (
        typeof pending?.text === "string" &&
        pending.path === location.pathname &&
        Date.now() - pending.time < 60_000
      )
        notify(pending.text);
    } catch {
      /* Notifications also work when browser storage is unavailable. */
    }
    return () => window.removeEventListener(channel, receive);
  }, []);
  return (
    <div className="notice-stack" aria-label="Notifications">
      {items.map((item) => (
        <Notice
          key={item.id}
          item={item}
          dismiss={() =>
            setItems((list) => list.filter((x) => x.id !== item.id))
          }
        />
      ))}
    </div>
  );
}
function Notice({ item, dismiss }: { item: Toast; dismiss: () => void }) {
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (hover || focused) return;
    const timer = window.setTimeout(
      dismiss,
      item.kind === "error" ? 8500 : 4800,
    );
    return () => window.clearTimeout(timer);
  }, [item.kind, dismiss, hover, focused]);
  const Icon =
    item.kind === "error" ? CircleAlert : item.kind === "info" ? Info : Check;
  return (
    <div
      className="notice"
      data-kind={item.kind}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <Icon aria-hidden size={17} />
      <span role={item.kind === "error" ? "alert" : "status"}>{item.text}</span>
      <button type="button" onClick={dismiss} aria-label="Dismiss notification">
        <X size={15} />
      </button>
    </div>
  );
}
