"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import type { ResultView, RoundView } from "../../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { Highlight } from "../table/Highlight";
import { endOf, takesOf, type Take } from "../table/replay";
import { ReplayPaper } from "../table/ReplayPaper";

type Drawing = NonNullable<RoundView["drawing"]>;

/** The theme is read before the pen starts again. */
const READ_MS = 1000;
const REPLAY_MS = 3400;
const HOLD_MS = 450;
/** Acid green alone is lost on cream: ink underneath gives it an edge. */
const SUS_COATS = [
  { color: "var(--color-ink)", width: 2.2 },
  { color: "var(--color-sus)", width: 1.3 },
];

/** When the exhibit plays, in ms on the same clock as the rest of the results. */
export function exhibitTimes({ strokes }: Drawing, secretAt: number) {
  const takes = takesOf(strokes, REPLAY_MS, secretAt + READ_MS);
  return { takes, markAt: endOf(takes) + HOLD_MS };
}

/**
 * The drawing on show. It is drawn once more, now that everybody knows the
 * theme, and then the strokes of the SUS light up over the rest.
 */
export function Exhibit({
  drawing,
  impostorIds,
  startedAt,
  takes,
  markAt,
  isShown,
  isEarly,
  caption,
  aside,
  children,
  className,
}: {
  drawing: Drawing;
  impostorIds: ResultView["impostorIds"];
  startedAt: number;
  takes: readonly Take[];
  markAt: number;
  isShown: boolean;
  /** Up before the theme is: a guess is stuck on it. */
  isEarly: boolean;
  /** The theme, on a slip over the top edge. */
  caption: ReactNode;
  aside: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const { strokes, palette } = drawing;
  const step = useTimeline(startedAt, [takes[0]?.at ?? markAt, ...takes.slice(1).map(({ at }) => at), endOf(takes), markAt]);
  const isMarked = step > strokes.length + 1;
  const marked = strokes.filter((stroke) => impostorIds.includes(stroke.playerId));
  const many = impostorIds.length > 1;

  useBeats(startedAt, [
    ...takes.map(({ at }, index) => ({ at, run: () => strokes[index]?.ink && playSfx("stroke") })),
    { at: markAt, run: () => playSfx("spotlight") },
  ]);

  return (
    <div className={cn("relative flex min-w-0 flex-col items-center short:flex-row short:justify-center short:gap-3", className)}>
      <m.div
        initial={false}
        animate={isShown ? { opacity: 1, y: 0, rotate: 0.8 } : { opacity: 0, y: -46, rotate: 6 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        aria-hidden={!isShown}
        className="relative z-1 -mb-3 max-w-full short:mb-0 short:min-w-0"
      >
        {caption}
        <div className="mt-2 hidden text-center short:block">{aside}</div>
      </m.div>
      <m.div
        initial={false}
        animate={isShown || isEarly ? { opacity: 1, y: 0, rotate: -0.8 } : { opacity: 0, y: 46, rotate: -5 }}
        transition={{ type: "spring", stiffness: 230, damping: 21, delay: isShown && !isEarly ? 0.18 : 0 }}
        className="relative w-full [container-type:inline-size] short:w-[min(50dvh,52%)] short:shrink-0"
      >
        <ReplayPaper
          strokes={strokes}
          palette={palette}
          takes={takes}
          // Whole until the pen starts over.
          step={step === 0 ? strokes.length + 1 : step}
          label={`Desenho da mesa, ${strokes.length} traços`}
          className="w-full"
        >
          {/* The rest goes pale under a wash of paper, so the green has nothing to fight. */}
          <span aria-hidden className={cn("absolute inset-0 bg-paper transition-opacity duration-500", isMarked ? "opacity-75" : "opacity-0")} />
          <Highlight
            strokes={marked}
            coats={SUS_COATS}
            className={cn("transition-opacity duration-300", !isMarked && "opacity-0")}
          />
        </ReplayPaper>
        {isMarked ? (
          <m.p
            initial={{ scale: 1.7, rotate: -9, opacity: 0 }}
            animate={{ scale: 1, rotate: -1.5, opacity: 1 }}
            transition={{ type: "spring", stiffness: 480, damping: 21 }}
            className="felt felt-sus display absolute inset-x-0 -bottom-2 mx-auto w-fit whitespace-nowrap px-4 py-1.5 text-[length:clamp(1rem,8cqw,1.75rem)] text-ink [--lift:0.15rem] [--radius-felt:0.6rem]"
          >
            {marked.some((stroke) => stroke.ink) ? (many ? "Foram os SUS!" : "Foi o SUS!") : "Em branco!"}
          </m.p>
        ) : null}
        {children}
      </m.div>
      <div aria-hidden={!isShown} className={cn("mt-3 text-center transition-opacity duration-400 short:hidden", !isShown && "opacity-0")}>
        {aside}
      </div>
    </div>
  );
}
