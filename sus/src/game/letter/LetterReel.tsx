"use client";

import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import { LETTER_LANDS_MS } from "../../../convex/game/letter";
import { playSfx, prepareLine, say, type LineId } from "@/director/audio";
import { serverNow, useBeats, useClockEpoch } from "@/director/clock";
import { PHASE_CUES } from "@/director/cues";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { useRound } from "../GameProvider";
import { prefersCalm } from "../phases/table/fx";
import css from "./letter.module.css";
import { LetterTile } from "./LetterTile";

const WHEEL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Letters that go by before the one that stays, one per tick of the `letterReel` sound. */
const CLICKS = 34;
/** The last ones are counted out loud: each stops, and gives in to the next. */
const SLOW_CLICKS = 6;
const LAMPS = 5;

/** Losing speed evenly: how far into the spin each letter reaches the middle, 0 to 1. */
const clickAt = (click: number) => 1 - Math.sqrt(1 - click / CLICKS);

/** One letter above the middle, one below, and everything that went by. */
const SLOTS = CLICKS + 3;
const SPIN: Keyframe[] = Array.from({ length: CLICKS + 1 }, (_, click) => ({
  offset: clickAt(click),
  transform: `translate3d(0, ${(-(CLICKS - click + 0.55) / SLOTS) * 100}%, 0)`,
  easing: click < CLICKS - SLOW_CLICKS ? "linear" : "cubic-bezier(0.7, 0, 0.35, 1)",
}));

/**
 * The drum with the alphabet, on the clock of the whole table: whoever reloads
 * halfway joins it where it is. It runs through the letters in order, so the
 * table sees the right one coming and still fears the next.
 */
export function LetterReel({ letter, hasLanded, layoutId }: { letter: string; hasLanded: boolean; layoutId: string }) {
  const { round } = useRound();
  const strip = useRef<HTMLDivElement>(null);
  const machine = useRef<HTMLDivElement>(null);
  const clock = useClockEpoch();
  const startedAt = round.phaseStartedAt;
  const target = WHEEL.indexOf(letter);

  useEffect(() => {
    if (prefersCalm()) return;
    const spin = strip.current?.animate(SPIN, { duration: LETTER_LANDS_MS, fill: "both" });
    if (spin) spin.currentTime = serverNow() - startedAt;
    return () => spin?.cancel();
  }, [startedAt, clock]);

  const line = `letter${letter}` as LineId;
  useEffect(() => prepareLine(line), [line]);

  useBeats(startedAt, [
    {
      at: 0,
      run: () => {
        stage.light("suspense");
        playSfx("letterReel");
      },
    },
    {
      at: LETTER_LANDS_MS,
      run: () => {
        stage.light(PHASE_CUES[round.phase].light);
        stage.shake();
        buzz([30, 40, 90]);
        playSfx("ballotReveal");
        say(line);
        const box = machine.current?.getBoundingClientRect();
        if (box) stage.burst("confetti", { x: box.left + box.width / 2, y: box.top, amount: 45 });
      },
    },
  ]);

  return (
    <div aria-hidden ref={machine} data-landed={hasLanded || undefined} className={cn("felt felt-velvet [--stitch:transparent]", css.machine)}>
      <span className={css.pointer} />
      <Lamps />
      <div className={css.window}>
        <div ref={strip} className={css.strip} style={{ transform: SPIN[0]!.transform as string }}>
          {Array.from({ length: SLOTS }, (_, slot) => (
            <span key={slot} className={cn("display", css.slot)}>
              {WHEEL[(target + 1 - slot + 2 * WHEEL.length) % WHEEL.length]}
            </span>
          ))}
        </div>
      </div>
      <Lamps />
      {hasLanded ? (
        <span className={css.landing}>
          <m.span layoutId={layoutId} className="block">
            <span className="block transition-transform duration-500 ease-pop starting:scale-75 motion-reduce:transition-opacity motion-reduce:starting:scale-100 motion-reduce:starting:opacity-0">
              <LetterTile letter={letter} state="on" />
            </span>
          </m.span>
        </span>
      ) : null}
      <span className={css.pointer} />
    </div>
  );
}

function Lamps() {
  return (
    <span className={css.lamps}>
      {Array.from({ length: LAMPS }, (_, lamp) => (
        <span key={lamp} className={css.lamp} style={{ animationDelay: `${lamp * -0.12}s` }} />
      ))}
    </span>
  );
}
