"use client";
import { useEffect } from "react";

// Some mobile keyboards resize only the visual viewport. Keep the composer and
// dialogs inside its visible area while leaving pinch-to-zoom under user control.
export function ViewportBounds() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    function update() {
      const visible = window.visualViewport!;
      if (
        Math.abs(visible.scale - 1) < 0.01 &&
        visible.height < root.clientHeight - 1
      ) {
        root.style.setProperty("--visible-height", visible.height + "px");
        root.style.setProperty("--visible-top", visible.offsetTop + "px");
        root.style.setProperty(
          "--keyboard-inset",
          Math.max(0, root.clientHeight - visible.height - visible.offsetTop) +
            "px",
        );
      } else {
        root.style.removeProperty("--visible-height");
        root.style.removeProperty("--visible-top");
        root.style.removeProperty("--keyboard-inset");
      }
    }
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      root.style.removeProperty("--visible-height");
      root.style.removeProperty("--visible-top");
      root.style.removeProperty("--keyboard-inset");
    };
  }, []);
  return null;
}
