"use client";

import { useEffect, useRef } from "react";

/**
 * Keeps a dock of controls right above the on-screen keyboard. Android already
 * shrinks the page (interactiveWidget), so there this measures zero; iOS lays
 * the keyboard over it, and the dock rides up by exactly what got covered.
 * `follow: "field"` only keeps the focused sheet in view, for docks taller than
 * what the keyboard leaves. While up, the element carries `data-lifted`.
 */
export function useKeyboardLift<T extends HTMLElement>(follow: "dock" | "field" = "dock") {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    const view = window.visualViewport;
    if (!el || !view) return;
    let lift = 0;
    const place = () => {
      const field = document.activeElement;
      const isTyping = field instanceof HTMLElement && el.contains(field) && field.matches("input, textarea");
      const target = follow === "field" && isTyping ? (field.closest("label") ?? field) : el;
      const floor = view.offsetTop + view.height;
      const rest = target.offsetHeight + topOf(target);
      const next = isTyping && view.scale === 1 ? Math.max(0, Math.round(rest - floor + 12)) : 0;
      if (next === lift) return;
      lift = next;
      el.style.transform = lift > 0 ? `translate3d(0, ${-lift}px, 0)` : "";
      el.toggleAttribute("data-lifted", lift > 0);
    };
    view.addEventListener("resize", place);
    view.addEventListener("scroll", place);
    el.addEventListener("focusin", place);
    // The next field may be taking the focus: look again once it settled.
    const later = () => requestAnimationFrame(place);
    el.addEventListener("focusout", later);
    return () => {
      view.removeEventListener("resize", place);
      view.removeEventListener("scroll", place);
      el.removeEventListener("focusin", place);
      el.removeEventListener("focusout", later);
      el.style.transform = "";
      el.removeAttribute("data-lifted");
    };
  }, [follow]);

  return ref;
}

/** Top edge in layout pixels, ignoring transforms (ours included). */
function topOf(el: HTMLElement) {
  let top = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) {
    top += node.offsetTop - (node === el ? 0 : node.scrollTop);
  }
  return top;
}
