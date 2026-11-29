"use client";
import Link from "next/link";
import { ArrowUpRight, Menu } from "lucide-react";
import { MobileNavMenu } from "./mobile-nav-menu";
const sections = [
  ["#challenge", "Our approach"],
  ["#collection", "Data collection"],
  ["#roadmap", "Roadmap"],
] as const;
export function LandingNav() {
  return (
    <nav aria-label="Main navigation">
      {sections.map(([href, label]) => (
        <a key={href} href={href}>
          {label}
        </a>
      ))}
      <Link href="/pitch-deck">Pitch deck</Link>
      <MobileNavMenu
        className="mobile-index"
        label="Page sections"
        trigger={<Menu size={20} aria-hidden />}
      >
        {[...sections, ["#comparison", "Compare tools"]].map(
          ([href, label]) => (
            <a href={href} key={href}>
              {label}
            </a>
          ),
        )}
        <Link href="/pitch-deck">Pitch deck</Link>
      </MobileNavMenu>
      <Link href="/auth" className="sign-link">
        Sign in <ArrowUpRight size={15} />
      </Link>
    </nav>
  );
}
