"use client";

import { useEffect, useRef } from "react";
import { SHAKE_EVENT } from "./control";

/** Wraps everything that plays in front of the set, so an impact moves it. */
export function ShakeRoot({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const shake = () => {
      el.classList.remove("stage-shake");
      void el.offsetWidth; // restart the animation
      el.classList.add("stage-shake");
    };
    // The class must go: a leftover animation would keep a containing block
    // alive and break position: fixed descendants.
    const done = (event: AnimationEvent) => {
      if (event.animationName === "stage-shake") el.classList.remove("stage-shake");
    };
    window.addEventListener(SHAKE_EVENT, shake);
    el.addEventListener("animationend", done);
    return () => {
      window.removeEventListener(SHAKE_EVENT, shake);
      el.removeEventListener("animationend", done);
    };
  }, []);

  return (
    // The clip keeps a shaken, slightly turned page from flashing scrollbars.
    <div className="z-play relative min-h-dvh overflow-clip">
      <div ref={ref} className="min-h-dvh">
        {children}
      </div>
    </div>
  );
}
