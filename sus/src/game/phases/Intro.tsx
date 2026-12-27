"use client";

import * as m from "motion/react-m";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { playSfx, say, type LineId } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { stage } from "@/stage";
import { Sign } from "@/ui";
import { useRound } from "../GameProvider";
import { Ruler } from "../scale/Ruler";
import { Poles } from "../scale/ScaleSign";
import styles from "./opening/opening.module.css";
import { StillLit } from "./opening/StillLit";

/** ms after the phase starts. The curtain needs 700 to close and 950 to open. */
const CLOSE = 0;
const SIGN = 520;
const TAG = 1120;
const LIFT = 2380;
const OPEN = 2500;
const MARKS = [CLOSE, SIGN, TAG, LIFT, OPEN];

/** Curtain down, the round number drops in on ropes, curtain up. */
export function Intro() {
  const { round, room } = useRound();
  const step = useTimeline(round.phaseStartedAt, MARKS);
  // With lives at stake nobody knows which round is the last.
  const isLast = !round.lives && round.number >= room.settings.rounds && room.settings.rounds > 1;
  const isShut = step >= 1 && step < 5;

  useEffect(() => {
    if (!isShut) return;
    stage.curtain("closed");
    // The set moves in behind the cloth and pulls back as it opens.
    const dolly = setTimeout(() => stage.camera("tight"), 700);
    return () => {
      clearTimeout(dolly);
      stage.camera("wide");
      stage.curtain("open");
    };
  }, [isShut]);

  useBeats(round.phaseStartedAt, [
    { at: CLOSE, run: () => playSfx("curtainClose") },
    {
      at: SIGN + 160,
      run: () => {
        if (round.city) say("cityIntro");
        else if (isLast) say("roundFinal");
        // Recorded up to nine, which only the modes with lives go past.
        else if (!round.lives || round.number <= 9) say(`round${Math.min(9, round.number)}` as LineId);
      },
    },
    { at: OPEN, run: () => playSfx("curtainOpen") },
  ]);

  const others = round.impostorCount > 1;
  return createPortal(
    <div className="z-front pointer-events-none fixed inset-0 overflow-hidden">
      <m.div
        initial={false}
        animate={step >= 2 && step < 4 ? "down" : "up"}
        variants={{
          up: { y: "-120dvh", rotate: 0, transition: { type: "tween", duration: 0.5, ease: [0.6, -0.1, 0.8, 0.4] } },
          down: { y: 0, rotate: [-5, 3, -1.6, 0.8, 0], transition: { y: { type: "spring", stiffness: 150, damping: 15 }, rotate: { duration: 1.7, ease: "easeInOut" } } },
        }}
        className="absolute inset-x-0 -top-60 flex origin-top flex-col items-center"
      >
        <Ropes className="h-[calc(26dvh+15rem)] w-44 sm:w-64 short:h-[calc(3dvh+15rem)]" />
        <Sign className="-mt-1 min-w-[min(20rem,84vw)] sm:min-w-[30rem] short:py-6">
          <p className="display display-shadow text-[clamp(3.6rem,17vw,8rem)] text-paper short:text-[min(17vw,4.5rem)]">
            {round.city ? "Cidade" : isLast ? "Última" : "Rodada"}{" "}
            <span className="text-tungsten">{round.city ? (room.settings.rounds > 1 ? round.number : "dorme") : isLast ? "rodada" : round.number}</span>
          </p>
        </Sign>
        <m.div
          initial={false}
          animate={step >= 3 ? { y: 0, scaleY: 1 } : { y: "-70%", scaleY: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 13 }}
          className="-z-1 flex origin-top flex-col items-center"
        >
          <Ropes className="-mt-2 h-9 w-32 sm:w-44 short:h-6" />
          {round.lives ? (
            <StillLit />
          ) : (
            <div className="paper -mt-1 max-w-[88vw] px-6 py-3 text-center">
              {round.scale ? (
                <div className="mb-2.5 w-[min(76vw,30rem)] short:mb-1.5">
                  <p className="display mb-2 text-balance text-3xl wrap-anywhere sm:text-4xl short:mb-1 short:text-3xl">{round.scale.topic}</p>
                  <Ruler />
                  <Poles scale={round.scale} className="mt-1.5 font-semibold sm:text-lg short:text-base" />
                </div>
              ) : round.category ? (
                <p className="display text-3xl sm:text-4xl">{round.category}</p>
              ) : null}
              <p className={cn("text-lg font-semibold", !round.category && "sm:text-xl")}>
                {round.city ? sayTown(round.impostorCount) : others ? `Tem ${round.impostorCount} SUS no meio de vocês` : "Tem um SUS no meio de vocês"}
              </p>
            </div>
          )}
        </m.div>
      </m.div>
    </div>,
    document.body,
  );
}

const sayTown = (killers: number) => `${killers === 1 ? "Um assassino" : `${killers} assassinos`}, um anjo e um detetive`;

function Ropes({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex justify-between", className)}>
      <span className={cn("h-full", styles.rope)} />
      <span className={cn("h-full", styles.rope)} />
    </div>
  );
}
