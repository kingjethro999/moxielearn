"use client";
import { useState } from "react";
import { faqs } from "./faq";

export function FaqAccordion() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="faq-list">
      {faqs.map(({ q, a }, i) => {
        const isOpen = open === i;
        return (
          <div key={q} className={"faq-item" + (isOpen ? " open" : "")}>
            <button
              type="button"
              id={"faq-button-" + i}
              aria-expanded={isOpen}
              aria-controls={"faq-panel-" + i}
              onClick={() => setOpen(isOpen ? null : i)}
            >
              {q}
            </button>
            <div
              className="faq-answer"
              id={"faq-panel-" + i}
              role="region"
              aria-labelledby={"faq-button-" + i}
              aria-hidden={!isOpen}
            >
              <div>
                <p>{a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
