"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

type Option = { value: string; label: string; detail?: string };
export function SearchSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className = "",
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const selected = options.find((item) => item.value === value);
  const needle = query.trim().toLocaleLowerCase();
  const matches = options.filter((item) =>
    (item.label + " " + (item.detail ?? ""))
      .toLocaleLowerCase()
      .includes(needle),
  );
  const index = Math.max(0, Math.min(active, matches.length - 1));
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function show() {
    setQuery("");
    setActive(
      Math.max(
        0,
        options.findIndex((item) => item.value === value),
      ),
    );
    setOpen(true);
  }
  function choose(item: Option) {
    close();
    if (item.value !== value) onChange(item.value);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const popup = panel.current!;
    const button = trigger.current!;
    function position() {
      const box = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0,
        top = viewport?.offsetTop ?? 0;
      const viewWidth = viewport?.width ?? document.documentElement.clientWidth;
      const viewHeight = viewport?.height ?? innerHeight;
      const below = top + viewHeight - box.bottom,
        above = box.top - top;
      const flip = below < 210 && above > below;
      const space = flip ? above : below;
      // If the trigger is offscreen after a keyboard resize, keep the search and
      // options together inside the visible viewport.
      const dock =
        space < 145 || box.bottom < top || box.top > top + viewHeight;
      const width = Math.min(Math.max(box.width, 250), viewWidth - 16);
      Object.assign(popup.style, {
        width: width + "px",
        maxHeight: Math.min(325, dock ? viewHeight - 16 : space - 12) + "px",
        left:
          Math.max(left + 8, Math.min(box.left, left + viewWidth - width - 8)) +
          "px",
        top: (dock ? top + 8 : flip ? box.top - 5 : box.bottom + 5) + "px",
        bottom: "auto",
        transform: flip && !dock ? "translateY(-100%)" : "none",
      });
    }
    popup.showPopover?.();
    position();
    input.current?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (
        !popup.contains(event.target as Node) &&
        !button.contains(event.target as Node)
      )
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      popup.hidePopover?.();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [open]);
  useEffect(() => {
    if (open) {
      const row = panel.current?.querySelector<HTMLElement>(
        '[data-highlight="true"]',
      );
      const list = row?.parentElement;
      if (row && list) {
        const offset =
          row.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (offset < 0) list.scrollTop += offset;
        else if (offset + row.offsetHeight > list.clientHeight)
          list.scrollTop += offset + row.offsetHeight - list.clientHeight;
      }
    }
  }, [open, index, query]);
  return (
    <div className={"select-field " + className}>
      <label htmlFor={id + "-trigger"}>{label}</label>
      <button
        type="button"
        ref={trigger}
        id={id + "-trigger"}
        className="select-trigger"
        aria-haspopup="listbox"
        aria-describedby={id + "-value"}
        aria-expanded={open}
        aria-controls={open ? id + "-list" : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          }
        }}
      >
        <span id={id + "-value"}>{selected?.label ?? "Choose an option"}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div
          ref={panel}
          popover="manual"
          className="select-popup"
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              close();
              return;
            }
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (matches[index]) choose(matches[index]);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive(
                Math.max(
                  0,
                  Math.min(
                    matches.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            } else if (
              (event.key === "Home" || event.key === "End") &&
              !query
            ) {
              event.preventDefault();
              setActive(event.key === "Home" ? 0 : matches.length - 1);
            }
          }}
        >
          <div className="option-search">
            <Search size={16} aria-hidden />
            <input
              ref={input}
              role="combobox"
              aria-label={"Search " + label.toLowerCase()}
              autoComplete="off"
              aria-autocomplete="list"
              aria-controls={id + "-list"}
              aria-expanded="true"
              aria-activedescendant={
                matches[index] ? id + "-opt-" + index : undefined
              }
              placeholder="Search options…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
            />
          </div>
          <ul role="listbox" id={id + "-list"} aria-label={label}>
            {matches.map((item, i) => (
              <li
                role="option"
                key={item.value}
                id={id + "-opt-" + i}
                aria-selected={item.value === value}
                data-highlight={i === index}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                <span>
                  {item.label}
                  {item.detail && <small>{item.detail}</small>}
                </span>
                {item.value === value && <Check size={15} aria-hidden />}
              </li>
            ))}
          </ul>
          {!matches.length && (
            <p className="no-options" role="status">
              No matching options.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
