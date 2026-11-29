"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function PageProgress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const reading = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    delete document.documentElement.dataset.navigating;
  }, [path, query]);
  useEffect(() => {
    let frame = 0;
    function measure() {
      frame = 0;
      const span = document.documentElement.scrollHeight - window.innerHeight;
      const fraction = span > 32 ? Math.min(1, Math.max(0, scrollY / span)) : 0;
      if (reading.current)
        reading.current.style.transform = "scaleX(" + fraction + ")";
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    function restored() {
      delete document.documentElement.dataset.navigating;
      schedule();
    }
    window.addEventListener("pageshow", restored);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pageshow", restored);
    };
  }, []);
  return (
    <div className="page-meter" aria-hidden>
      <div className="reading-progress" ref={reading} />
      <div className="route-progress" />
    </div>
  );
}
