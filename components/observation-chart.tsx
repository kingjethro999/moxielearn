"use client";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

type Point = { year: number; value: number; raw?: string; status?: string };
const display = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const precision = new Intl.NumberFormat("en", { maximumSignificantDigits: 18 });
export function measurement(
  value: number,
  unit: string,
  exact = false,
  raw?: string,
) {
  const number =
    exact && raw ? raw : (exact ? precision : display).format(value);
  const unitLabel = ["Years", "Children"].includes(unit)
    ? unit.toLowerCase()
    : unit;
  return number + (unit.startsWith("%") ? "" : " ") + unitLabel;
}

export function ObservationChart({
  points,
  entity,
  metric,
  unit,
  selectedYear,
  onSelect,
  horizontal = false,
}: {
  points: Point[];
  entity: string;
  metric: string;
  unit: string;
  selectedYear?: number;
  onSelect?: (year: number) => void;
  horizontal?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const tipId = useId();
  const [hot, setHot] = useState<number | null>(null);
  const [scrollable, setScrollable] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const first = points[0],
    last = points.at(-1);
  const active = points.find((p) => p.year === hot);
  const min = Math.min(0, ...points.map((p) => p.value));
  const max = Math.max(0, ...points.map((p) => p.value));
  const span = max - min || 1;
  const baseline = (max / span) * 100;
  const focusYear = active?.year ?? selectedYear ?? last?.year;
  // Change only the plot's horizontal scroll position. A selection must not
  // pull the surrounding notebook or public page up to the figure.
  useLayoutEffect(() => {
    const view = scroller.current;
    if (!view || horizontal) return;
    function fit() {
      if (!view) return;
      setScrollable(view.scrollWidth > view.clientWidth + 1);
      const bar = buttons.current.get(selectedYear ?? last?.year ?? -1);
      if (!bar) return;
      const box = bar.getBoundingClientRect();
      const bounds = view.getBoundingClientRect();
      if (box.left < bounds.left) view.scrollLeft += box.left - bounds.left;
      else if (box.right > bounds.right)
        view.scrollLeft += box.right - bounds.right;
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(view);
    if (view.firstElementChild) observer.observe(view.firstElementChild);
    return () => observer.disconnect();
  }, [horizontal, selectedYear, first?.year, last?.year]);
  const positionTip = useCallback(
    (year: number) => {
      const box = buttons.current.get(year)?.getBoundingClientRect();
      const area = frame.current?.getBoundingClientRect();
      if (!area || !box) return;
      if (box.right <= area.left || box.left >= area.right) {
        setHot(null);
        return;
      }
      const pad = Math.min(118, area.width / 2);
      const center = horizontal
        ? area.width * 0.62
        : box.left - area.left + box.width / 2;
      setPosition({
        x: Math.max(pad, Math.min(center, area.width - pad)),
        y: horizontal ? box.top - area.top : 0,
      });
    },
    [horizontal],
  );
  function inspect(year: number) {
    positionTip(year);
    setHot(year);
  }
  useEffect(() => {
    if (hot === null || !frame.current) return;
    const observer = new ResizeObserver(() => positionTip(hot));
    observer.observe(frame.current);
    const outside = (e: PointerEvent) => {
      if (!frame.current?.contains(e.target as Node)) setHot(null);
    };
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHot(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", dismiss);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", dismiss);
    };
  }, [hot, positionTip]);
  if (!first || !last) return null;
  const years = last.year - first.year + 1;
  const track = {
    gridTemplateColumns: "repeat(" + years + ", minmax(0, 1fr))",
  };
  return (
    <div
      className={
        horizontal ? "metric-chart horizontal" : "metric-chart vertical"
      }
      ref={frame}
      data-scrollable={scrollable}
      onMouseLeave={() => setHot(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHot(null);
      }}
    >
      <div
        className="metric-scroll"
        ref={scroller}
        onScroll={() => {
          if (hot !== null) positionTip(hot);
        }}
      >
        <div
          className="metric-series"
          style={{ "--year-count": years } as CSSProperties}
        >
          <div
            className="metric-plot"
            role="group"
            aria-label={entity + " · " + metric}
            style={
              horizontal
                ? undefined
                : ({ ...track, "--baseline": baseline + "%" } as CSSProperties)
            }
          >
            {points.map((point, index) => {
              const ratio = (Math.abs(point.value) / span) * 100;
              return (
                <button
                  key={point.year}
                  type="button"
                  ref={(el) => {
                    if (el) buttons.current.set(point.year, el);
                    else buttons.current.delete(point.year);
                  }}
                  tabIndex={point.year === focusYear ? 0 : -1}
                  aria-label={
                    point.year +
                    " · " +
                    measurement(point.value, unit, true, point.raw)
                  }
                  aria-describedby={hot === point.year ? tipId : undefined}
                  aria-pressed={
                    onSelect ? point.year === selectedYear : undefined
                  }
                  data-hot={hot === point.year}
                  style={
                    horizontal
                      ? undefined
                      : { gridColumn: point.year - first.year + 1, gridRow: 1 }
                  }
                  onFocus={() => inspect(point.year)}
                  onMouseEnter={() => inspect(point.year)}
                  onClick={() => {
                    inspect(point.year);
                    onSelect?.(point.year);
                  }}
                  onKeyDown={(e) => {
                    const dest =
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? points.length - 1
                          : e.key === "ArrowLeft" || e.key === "ArrowUp"
                            ? index - 1
                            : e.key === "ArrowRight" || e.key === "ArrowDown"
                              ? index + 1
                              : undefined;
                    if (dest === undefined) return;
                    e.preventDefault();
                    buttons.current
                      .get(
                        points[Math.max(0, Math.min(dest, points.length - 1))]
                          .year,
                      )
                      ?.focus();
                  }}
                >
                  {horizontal && <span>{point.year}</span>}
                  <i
                    aria-hidden
                    style={
                      horizontal
                        ? { width: ratio + "%" }
                        : {
                            height: ratio + "%",
                            top:
                              (point.value >= 0 ? baseline - ratio : baseline) +
                              "%",
                          }
                    }
                  />
                  {horizontal && <strong>{display.format(point.value)}</strong>}
                </button>
              );
            })}
          </div>
          {!horizontal && (
            <div
              className="chart-years"
              style={track}
              data-dense={years > 7}
              aria-hidden
            >
              {points.map((p) => (
                <span
                  key={p.year}
                  data-first={p === first}
                  data-last={p === last}
                  style={{ gridColumn: p.year - first.year + 1 }}
                >
                  {p.year}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {scrollable && (
        <small className="chart-scroll-hint">
          Scroll the chart to explore more years.
        </small>
      )}
      {active && (
        <div
          className="metric-tip"
          role="tooltip"
          id={tipId}
          style={{ left: position.x, top: position.y }}
        >
          <small>
            {entity} · {active.year}
          </small>
          <strong>{measurement(active.value, unit, true, active.raw)}</strong>
          <span>{metric}</span>
          {active.status && <span>{active.status}</span>}
        </div>
      )}
    </div>
  );
}
