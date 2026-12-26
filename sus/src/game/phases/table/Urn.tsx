"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { EASE_FALL, play, thump } from "./fx";

export type UrnHandle = {
  /** Where a ballot has to go in, in viewport px. */
  slot: () => { x: number; y: number; width: number };
  /** The ballot is in: sound, weight. */
  receive: () => void;
};

/** Slot position and tilt, measured on public/art/props/urna.webp. */
const SLOT = { x: 0.505, y: 0.225, width: 0.4, tilt: 7 };

/**
 * The ballot box. Its count is painted on the cardboard, and every vote that
 * arrives drops in as a blank slip: the table sees that it fell, never whose.
 */
export function Urn({
  ref,
  votes,
  total,
  className,
}: {
  ref?: Ref<UrnHandle>;
  /** Votes of other people. The viewer's own ballot flies in by itself. */
  votes: number;
  total: { done: number; all: number };
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLSpanElement>(null);

  useImperativeHandle(ref, () => ({
    slot() {
      const rect = box.current!.getBoundingClientRect();
      return { x: rect.left + rect.width * SLOT.x, y: rect.top + rect.height * SLOT.y, width: rect.width * SLOT.width };
    },
    receive() {
      playSfx("ballotDrop");
      buzz(25);
      thump(box.current, 0.09);
    },
  }));

  const before = useRef(votes);
  useEffect(() => {
    const isNew = votes > before.current;
    before.current = votes;
    if (!isNew) return;
    let gone = false;
    void play(
      slip.current,
      [
        { transform: "translate3d(-50%, -420%, 0) rotate(-14deg)", opacity: 0 },
        { transform: "translate3d(-46%, -240%, 0) rotate(16deg)", opacity: 1, offset: 0.4, easing: EASE_FALL },
        { transform: `translate3d(-50%, -90%, 0) rotate(${SLOT.tilt}deg)`, opacity: 1, offset: 0.85 },
        { transform: `translate3d(-50%, 0, 0) rotate(${SLOT.tilt}deg) scaleY(0.05)`, opacity: 1 },
      ],
      { duration: 620, easing: "ease-out" },
    ).then(() => {
      if (gone) return;
      playSfx("ballotDrop", { gain: 0.45 });
      thump(box.current, 0.04);
    });
    return () => {
      gone = true;
    };
  }, [votes]);

  return (
    <div className={cn("relative aspect-square shrink-0", className)}>
      <div ref={box} className="absolute inset-0 origin-bottom">
        {/* eslint-disable-next-line @next/next/no-img-element -- local prop */}
        <img src="/art/props/urna.webp" alt="" width={512} height={512} className="h-full w-full object-contain" />
        <p
          role="status"
          className="display absolute left-[10%] top-[46%] flex h-[38%] w-[56%] rotate-6 skew-y-1 items-center justify-center text-ink/85"
        >
          <span aria-hidden className="whitespace-nowrap text-[length:clamp(1.25rem,1.6em,2.6rem)] tabular-nums">
            {total.done}/{total.all}
          </span>
          <span className="sr-only">
            {total.done} de {total.all} votos na urna
          </span>
        </p>
      </div>
      <span
        ref={slip}
        aria-hidden
        className="paper absolute h-[18%] opacity-0"
        style={{ left: `${SLOT.x * 100}%`, bottom: `${(1 - SLOT.y) * 100}%`, width: `${SLOT.width * 100}%` }}
      />
    </div>
  );
}
