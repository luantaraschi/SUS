"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps an element inside what the on-screen keyboard leaves visible. Android
 * shrinks the page by itself (interactive-widget); iOS only moves the visual
 * viewport, so the hidden strips become padding. No React state involved.
 */
export function useKeyboardRoom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      if (viewport.scale > 1.01) return; // Pinch zoom, not a keyboard.
      const box = el.getBoundingClientRect();
      const above = Math.max(0, viewport.offsetTop - box.top);
      const below = Math.max(0, box.bottom - (viewport.offsetTop + viewport.height));
      el.style.paddingTop = above > 1 ? `${above}px` : "";
      el.style.paddingBottom = below > 1 ? `${below}px` : "";
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [ref]);
}
