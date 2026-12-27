"use client";

import { useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/cn";
import { EASE_FALL, play, prefersCalm } from "./fx";
import type { UrnHandle } from "./Urn";

export type BallotHandle = { cast: (urn: UrnHandle) => Promise<void> };

/**
 * A ballot made of two halves, so it can really fold: the lower half closes
 * over the upper one, and what is left flies into the slot.
 */
export function Ballot({
  ref,
  children,
  className,
  snug = false,
}: {
  ref?: Ref<BallotHandle>;
  children: ReactNode;
  className?: string;
  /** Narrower margins on phones, for ballots with a whole answer on them. */
  snug?: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const folded = useRef<HTMLDivElement>(null);
  const flap = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    async cast(urn) {
      const el = sheet.current;
      if (!el || !face.current || !folded.current) return;
      if (prefersCalm()) return urn.receive();
      const box = el.getBoundingClientRect();
      const slot = urn.slot();
      const dx = slot.x - (box.left + box.width / 2);
      const dy = slot.y - (box.top + box.height / 4);
      const scale = slot.width / box.width;

      face.current.style.visibility = "hidden";
      folded.current.style.visibility = "visible";
      await play(flap.current, [{ transform: "rotateX(0deg)" }, { transform: "rotateX(180deg)" }], {
        duration: 240,
        easing: "cubic-bezier(0.5, 0, 0.6, 1)",
        fill: "forwards",
      });
      await play(
        el,
        [
          { transform: "translate3d(0, 0, 0) rotate(0deg) scale(1)", easing: "cubic-bezier(0.3, 0, 0.5, 1)" },
          {
            transform: `translate3d(${dx * 0.7}px, ${dy - 90}px, 0) rotate(-9deg) scale(${(scale + 1) / 2.4})`,
            offset: 0.5,
            easing: "ease-in-out",
          },
          { transform: `translate3d(${dx}px, ${dy - 46}px, 0) rotate(7deg) scale(${scale})`, offset: 0.74, easing: EASE_FALL },
          { transform: `translate3d(${dx}px, ${dy}px, 0) rotate(7deg) scale(${scale}, 0.03)` },
        ],
        { duration: 560, fill: "forwards" },
      );
      urn.receive();
    },
  }));

  return (
    <div className={cn("relative perspective-[50rem]", className)}>
      <div ref={sheet} className="relative h-full origin-[50%_25%] transform-3d">
        <div ref={face} className={cn("paper h-full px-4 py-3 sm:px-6 sm:py-5", snug && "px-3.5 py-2.5 short:px-3 short:py-2")}>
          {children}
        </div>
        <div ref={folded} aria-hidden className="invisible absolute inset-0 transform-3d">
          <div className="paper absolute inset-x-0 top-0 h-1/2 rounded-b-none" />
          <div ref={flap} className="absolute inset-x-0 bottom-0 h-1/2 origin-top transform-3d">
            <div className="paper absolute inset-0 rounded-t-none backface-hidden shadow-none" />
            <div className="paper absolute inset-0 rotate-x-180 rounded-t-none backface-hidden [--color-paper:#f0dcb6]" />
          </div>
        </div>
      </div>
    </div>
  );
}
