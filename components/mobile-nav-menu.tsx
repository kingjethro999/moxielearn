"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function MobileNavMenu({
  label,
  trigger,
  children,
  className,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  className: string;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = menu.current!;
    const desktop = window.matchMedia("(min-width: 721px)");
    function closeOnOutside(event: PointerEvent) {
      if (element.open && !element.contains(event.target as Node))
        element.open = false;
    }
    function onResize() {
      if (desktop.matches) element.open = false;
    }
    document.addEventListener("pointerdown", closeOnOutside);
    desktop.addEventListener("change", onResize);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      desktop.removeEventListener("change", onResize);
    };
  }, []);
  return (
    <details
      className={"mobile-nav-menu " + className}
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape" && menu.current?.open) {
          event.preventDefault();
          menu.current.open = false;
          summary.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          event.currentTarget.open = false;
      }}
    >
      <summary aria-label={label} ref={summary}>
        {trigger}
      </summary>
      <div
        className="mobile-menu-links"
        onClick={(event) => {
          if ((event.target as Element).closest("a") && menu.current) {
            menu.current.open = false;
            summary.current?.focus({ preventScroll: true });
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}
