"use client";

import * as m from "motion/react-m";
import { useMemo } from "react";
import type { ResultView } from "../../../../convex/game/types";
import { useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { useRound } from "../../GameProvider";
import { Needle, Ruler, shiftTo } from "../../scale/Ruler";
import { Poles } from "../../scale/ScaleSign";
import type { Scale } from "../../../../convex/game/scale";
import { sweepTo } from "../../scale/sweep";
import { SweepNeedle } from "../../scale/SweepNeedle";
import styles from "../../scale/ruler.module.css";
import { PaperLine, type Slip } from "../opening/PaperLine";
import { nameOf } from "./people";

/** The needle lands, the headline is read, and only then the examples come out to be laughed at. */
export const EXAMPLES_MS = 1500;

function howFar(gap: number) {
  if (gap === 0) return "Na mosca!";
  if (gap === 1) return "Foi por um tiquinho.";
  return gap < 4 ? "Chegou perto." : "Passou longe.";
}

/**
 * The number, found by the needle in front of everybody. Under it, what each
 * person said it was worth, with the examples of the SUS in green.
 */
export function ScaleReveal({
  result,
  scale,
  startedAt,
  sweepAt,
  sweepMs,
  isShown,
}: {
  result: ResultView;
  scale: Scale;
  startedAt: number;
  /** When the needle leaves, and how long it takes to make up its mind. */
  sweepAt: number;
  sweepMs: number;
  isShown: boolean;
}) {
  const game = useRound();
  const number = Number(result.word);
  const guess = result.guess ? Number(result.guess.text) : null;
  const legs = useMemo(() => sweepTo(number, guess, sweepAt, sweepMs), [number, guess, sweepAt, sweepMs]);
  const landAt = sweepAt + sweepMs;
  const step = useTimeline(startedAt, [landAt, landAt + EXAMPLES_MS]);
  const [hasLanded, hasExamples] = [step > 0, step > 1];
  const isLong = scale.topic.length > 24;

  // The SUS last: that end of the cord is the one in view.
  const { clues } = game.round;
  const slips = useMemo<Slip[]>(() => {
    if (!clues.some(({ text }) => text)) return [];
    const isSus = (id: string) => (result.impostorIds as string[]).includes(id);
    return [...clues]
      .sort((a, b) => Number(isSus(a.playerId)) - Number(isSus(b.playerId)))
      .filter(({ text, playerId }) => text || isSus(playerId))
      .map(({ playerId, lap, text }) => ({
        id: `${lap}-${playerId}`,
        sus: isSus(playerId),
        body: (
          <>
            <span className="block text-sm font-semibold leading-tight text-ink/75">
              {nameOf(game, playerId)}
              {isSus(playerId) ? <span className="sr-only">, que era SUS</span> : null}
            </span>
            {text ? (
              <span className="display block whitespace-nowrap text-xl leading-[1.05]">{text}</span>
            ) : (
              <span className="block text-base italic leading-[1.3]">só de boca</span>
            )}
          </>
        ),
      }));
  }, [clues, result.impostorIds, game]);

  const verdict = (
    <Verdict result={result} gap={guess === null || !hasLanded ? null : Math.abs(guess - number)} />
  );

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-2 short:gap-1">
      <m.div
        initial={false}
        animate={isShown ? { opacity: 1, y: 0, rotate: 0.5 } : { opacity: 0, y: -46, rotate: 5 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        aria-hidden={!isShown}
        className="paper w-[min(100%,36rem)] px-4 lg:[--needle:2.7rem] lg:[--ruler-h:3.6rem] short:[--needle:1.75rem] pb-3 pt-2.5 sm:px-6 sm:pb-4 sm:pt-3.5 short:px-3.5 short:pb-2 short:pt-1.5"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 short:flex short:flex-wrap short:items-baseline short:gap-x-2">
            <span className={cn("display block text-balance text-velvet wrap-anywhere", isLong ? "text-xl sm:text-3xl lg:text-2xl short:text-lg" : "text-3xl sm:text-4xl short:text-2xl")}>{scale.topic}</span>
            <span className="block text-lg font-medium leading-tight short:text-base">{hasLanded ? "O número era" : "O número era..."}</span>
          </p>
          <span
            aria-live="polite"
            className={cn(
              "display grid size-15 shrink-0 place-items-center rounded-paper text-5xl leading-none sm:size-20 sm:text-6xl lg:size-16 lg:text-5xl short:size-11 short:text-4xl",
              hasLanded ? "text-paper" : "bg-paper-deep/60 text-ink/60",
            )}
          >
            {hasLanded ? (
              <m.span
                initial={{ scale: 1.9, rotate: -14 }}
                animate={{ scale: 1, rotate: 3 }}
                transition={{ type: "spring", stiffness: 520, damping: 17 }}
                className="grid size-full place-items-center rounded-paper bg-tomato shadow-[0_0.22rem_0_var(--color-tomato-deep)]"
              >
                {number}
              </m.span>
            ) : (
              "?"
            )}
          </span>
        </div>
        <Ruler
          // Clear of the tile above, or on a 10 the red needle gets lost in it.
          className="mt-2 sm:mt-3 lg:mt-2 short:mt-1.5"
          mark={hasLanded ? number : null}
          above={<SweepNeedle legs={legs} startedAt={startedAt} />}
          below={
            guess === null ? null : (
              <span className={styles.track} style={{ transform: `translateX(${shiftTo(guess)})` }}>
                <Needle tone="sus" up sign={hasLanded ? (guess === number ? "right" : "wrong") : null} />
              </span>
            )
          }
        />
        <Poles
          scale={scale}
          // A laptop has the width to say it between the two ends, and not the height for one more line.
          middle={<span className="hidden max-w-72 text-center font-normal lg:block">{verdict}</span>}
          className={cn("font-semibold sm:text-lg short:text-sm lg:text-base", guess === null ? "mt-2.5 short:mt-1.5" : "mt-1")}
        />
        <p className="mt-1.5 text-center text-base leading-snug sm:text-lg lg:hidden short:mt-0.5 short:text-sm">{verdict}</p>
      </m.div>
      {slips.length > 0 ? (
        <div
          aria-hidden={!hasExamples}
          inert={!hasExamples}
          className={cn("h-21 w-full short:h-18 transition-[opacity,transform] duration-500 ease-stage motion-reduce:transition-none", !hasExamples && "-translate-y-6 opacity-0")}
        >
          <PaperLine slips={slips} label="Os exemplos da mesa" empty="" className="h-full" />
        </div>
      ) : null}
    </div>
  );
}

/** What the SUS had to go on, or what they made of it. */
function Verdict({ result: { guess, hint, impostorIds }, gap }: { result: ResultView; gap: number | null }) {
  if (guess) {
    return (
      <>
        O chute foi <b className="rounded-[0.2rem] bg-sus px-1.5 font-bold">{guess.text}</b>.
        <span className={cn("transition-opacity duration-300", gap === null && "opacity-0")}> {gap === null ? "Será?" : howFar(gap)}</span>
      </>
    );
  }
  const who = impostorIds.length > 1 ? "Quem era SUS" : "O SUS";
  return hint ? (
    <>
      {who} só sabia que era <b className="whitespace-nowrap font-bold">{hint.toLowerCase()}</b>.
    </>
  ) : (
    <>{who} não tinha dica nenhuma.</>
  );
}
