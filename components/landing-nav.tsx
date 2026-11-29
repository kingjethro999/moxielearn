"use client";
import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight, Menu } from "lucide-react";
const sections = [
  ["#challenge", "Our approach"],
  ["#collection", "Data collection"],
  ["#roadmap", "Roadmap"],
] as const;
export function LandingNav() {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <nav aria-label="Main navigation">
      {sections.map(([href, label]) => (
        <a key={href} href={href}>
          {label}
        </a>
      ))}
      <details className="mobile-index" ref={menu}>
        <summary aria-label="Page sections">
          <Menu size={18} />
        </summary>
        <div>
          {[...sections, ["#comparison", "Compare tools"]].map(
            ([href, label]) => (
              <a
                href={href}
                key={href}
                onClick={() => menu.current?.removeAttribute("open")}
              >
                {label}
              </a>
            ),
          )}
        </div>
      </details>
      <Link href="/auth" className="sign-link">
        Sign in <ArrowUpRight size={15} />
      </Link>
    </nav>
  );
}
