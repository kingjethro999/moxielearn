import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Download } from "lucide-react";
import { Brand } from "@/components/brand";
import { PitchDeck } from "@/components/pitch-deck";
import { slides } from "@/lib/pitch-deck/slides";
import "./pitch.css";

export const metadata: Metadata = {
  title: "Pitch deck",
  description:
    "Moxie Learn is a sourced research notebook that turns global education data into decisions. Explore the evidence or download the education pitch as a PDF or PowerPoint.",
};

export default function PitchPage() {
  return (
    <div className="pitch-page">
      <a className="skip" href="#pitch">
        Skip to pitch deck
      </a>
      <header className="pitch-mast">
        <Brand />
        <Link href="/datasets">
          Explore the data <ArrowUpRight size={15} />
        </Link>
      </header>
      <main id="pitch">
        <header className="pitch-tools">
          <div className="pitch-heading">
            <h1>Pitch deck</h1>
            <span>{slides.length} slides</span>
          </div>
          <div
            className="pitch-downloads"
            role="group"
            aria-label="Download the deck"
          >
            <a
              href="/pitch-deck/download/pdf"
              download="Moxie-Learn-Pitch-Deck.pdf"
            >
              <Download size={16} /> Download PDF
            </a>
            <a
              href="/pitch-deck/download/pptx"
              download="Moxie-Learn-Pitch-Deck.pptx"
            >
              <Download size={16} /> Download PPTX
            </a>
          </div>
        </header>
        <PitchDeck />
      </main>
    </div>
  );
}
