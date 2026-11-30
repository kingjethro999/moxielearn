"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Expand,
  List,
  X,
} from "lucide-react";
import explorer from "@/docs/education-explorer.webp";
import demoCode from "@/docs/school-access-qr.png";
import {
  artwork,
  slides,
  type Art,
  type PitchSlide,
} from "@/lib/pitch-deck/slides";
import { layout, page, type as typography } from "@/lib/pitch-deck/layout";
import { MobileNavMenu } from "./mobile-nav-menu";

const imageUrl: Record<Art, string> = {
  demoCode: demoCode.src,
  explorer: explorer.src,
  mark: "/icon.png",
  teamJethro: "/team/kingjethrojerry.jpg",
  teamHaku: "/team/hakuclement.jpeg",
};
const number = (n: number) => String(n).padStart(2, "0");
const fragment = (index: number) => "#slide-" + slides[index].id;
function watchHash(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}
function slideIndex() {
  return Math.max(
    0,
    slides.findIndex((_, i) => fragment(i) === window.location.hash),
  );
}
function go(index: number) {
  if (index >= 0 && index < slides.length)
    window.location.hash = fragment(index);
}

function SlideCanvas({ slide, index }: { slide: PitchSlide; index: number }) {
  return (
    <svg
      className="pitch-canvas"
      viewBox={`0 0 ${page.width} ${page.height}`}
      role="group"
      aria-label={`Slide ${index + 1} links`}
      focusable="false"
    >
      {layout(slide, index).map((item, i) => {
        if (item.kind === "rect")
          return (
            <rect
              key={i}
              aria-hidden="true"
              x={item.x}
              y={item.y}
              width={item.w}
              height={item.h}
              fill={item.color}
            />
          );
        if (item.kind === "image")
          return (
            <image
              key={i}
              aria-hidden="true"
              href={imageUrl[item.art]}
              x={item.x}
              y={item.y}
              width={item.w}
              height={item.h}
              preserveAspectRatio="xMidYMid slice"
            />
          );
        const style = typography[item.style];
        const words = (
          <text
            key={i}
            aria-hidden="true"
            fill={item.color}
            fontFamily={
              style.serif ? "var(--display)" : "var(--font-geist-sans)"
            }
            fontSize={style.size}
          >
            {item.value.split("\n").map((line, j) => (
              <tspan key={j} x={item.x} y={item.baseline + j * style.leading}>
                {line}
              </tspan>
            ))}
          </text>
        );
        return item.link ? (
          <a
            key={i}
            href={item.link}
            target="_blank"
            rel="noreferrer"
            aria-label={item.value}
          >
            {words}
          </a>
        ) : (
          words
        );
      })}
    </svg>
  );
}

// Semantic reading order for assistive technology and a reflowed slide on phones.
function SlideText({ slide }: { slide: PitchSlide }) {
  const { panel } = slide;
  return (
    <article className="pitch-reader" data-dark={slide.dark || undefined}>
      <h2>{slide.title.replaceAll("\n", " ")}</h2>
      {slide.body.split("\n\n").map((p) => (
        <p key={p}>{p.replaceAll("\n", " ")}</p>
      ))}
      {panel.kind === "entries" && (
        <dl>
          {panel.entries.map((entry) => (
            <div key={entry.heading}>
              <dt>{entry.heading}</dt>
              <dd>{entry.text.replaceAll("\n", " ")}</dd>
            </div>
          ))}
        </dl>
      )}
      {panel.kind === "figures" && (
        <>
          <dl className="pitch-mobile-figures">
            {panel.figures.map((f) => (
              <div key={f.label}>
                <dt>
                  {f.label.replaceAll("\n", " ")}
                  {f.source && (
                    <a href={f.source.url} target="_blank" rel="noreferrer">
                      {f.source.label} <ArrowUpRight size={13} />
                    </a>
                  )}
                </dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          {panel.date && <small>{panel.date}</small>}
        </>
      )}
      {panel.kind === "team" && (
        <dl className="pitch-mobile-team">
          {panel.members.map((m) => (
            <div key={m.name}>
              <dt>
                {m.name} · {m.role}
              </dt>
              <dd>{m.bio.replaceAll("\n", " ")}</dd>
            </div>
          ))}
        </dl>
      )}
      {panel.kind === "chart" && (
        <table>
          <caption>
            {panel.heading}
            <small>{panel.unit}</small>
          </caption>
          <thead>
            <tr>
              <th scope="col">Country</th>
              <th scope="col">Out of school</th>
            </tr>
          </thead>
          <tbody>
            {panel.points.map((p) => (
              <tr key={p.country}>
                <th scope="row">{p.country}</th>
                <td>{p.percent.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {panel.kind === "product" && (
        <figure className={"pitch-reader-" + panel.kind}>
          <Image
            src={imageUrl[panel.art]}
            alt={artwork[panel.art]}
            width={explorer.width}
            height={explorer.height}
            unoptimized
          />
          <figcaption>{panel.caption}</figcaption>
        </figure>
      )}
      {slide.action && (
        <a
          className="pitch-reader-action"
          href={slide.action.url}
          target="_blank"
          rel="noreferrer"
        >
          {slide.action.label} <ArrowUpRight size={15} />
        </a>
      )}
    </article>
  );
}

function Controls({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  return (
    <div className="pitch-controls">
      <span aria-live="polite" aria-atomic="true">
        Slide {number(index + 1)}{" "}
        <span className="pitch-of">of {number(slides.length)}</span>
        <span className="sr-only">. {slides[index].section}</span>
      </span>
      <div>
        {children}
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          aria-label="Previous slide"
          title="Previous slide (left arrow)"
        >
          <ArrowLeft size={18} />
        </button>
        <button
          type="button"
          onClick={() => go(index + 1)}
          disabled={index === slides.length - 1}
          aria-label="Next slide"
          title="Next slide (right arrow)"
        >
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

export function PitchDeck() {
  const index = useSyncExternalStore(watchHash, slideIndex, () => 0);
  const slide = slides[index];
  const viewer = useRef<HTMLDivElement>(null);
  const presentation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const focus = document.activeElement;
      if (focus !== document.body && !viewer.current?.contains(focus)) return;
      if (focus?.closest("input,textarea,select,[contenteditable=true]"))
        return;
      const destinations: Record<string, number> = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: slides.length - 1,
      };
      if (Object.hasOwn(destinations, event.key)) {
        event.preventDefault();
        go(destinations[event.key]);
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [index]);

  const contents = slides.map((s, i) => (
    <a
      key={s.id}
      href={fragment(i)}
      aria-current={index === i ? "step" : undefined}
    >
      <span>{number(i + 1)}</span>
      {s.section}
    </a>
  ));
  const scene = (
    <>
      <SlideCanvas slide={slide} index={index} />
      <SlideText slide={slide} />
    </>
  );
  return (
    <div className="pitch-layout" ref={viewer}>
      <nav className="pitch-index" aria-label="Deck contents">
        <h2>Contents</h2>
        {contents}
      </nav>
      <div className="pitch-main">
        <MobileNavMenu
          label="Choose a slide"
          className="pitch-mobile-index"
          trigger={
            <>
              <List size={17} /> Contents <ChevronDown size={16} />
            </>
          }
        >
          {contents}
        </MobileNavMenu>
        <div className="pitch-stage">{scene}</div>
        <Controls index={index}>
          <button
            type="button"
            className="pitch-present"
            onClick={() => presentation.current?.showModal()}
          >
            <Expand size={16} /> Present
          </button>
        </Controls>
        <section className="pitch-notes" aria-label="Presenter note">
          <h2>Presenter note</h2>
          <div>
            <p>{slide.note}</p>
            <a href={slide.source.url} target="_blank" rel="noreferrer">
              {slide.source.label} <ArrowUpRight size={14} />
            </a>
          </div>
        </section>
      </div>
      <dialog
        ref={presentation}
        className="pitch-presentation"
        aria-label="Pitch deck presentation"
      >
        <div className="pitch-projector">{scene}</div>
        <Controls index={index}>
          <button
            type="button"
            className="pitch-present"
            onClick={() => presentation.current?.close()}
          >
            <X size={17} /> Exit
          </button>
        </Controls>
      </dialog>
    </div>
  );
}
