"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useState } from "react";
import { FACES, type FaceId } from "../../../convex/game/orders";
import { playSfx } from "@/director/audio";
import { FaceMask } from "@/game/orders/FaceMask";
import { cn } from "@/lib/cn";
import { buzz, Puppet, type CastId } from "@/stage";
import { Counter, Frame, GreenGlow } from "./HowToPlay";

const POP = { type: "spring", stiffness: 420, damping: 24 } as const;

const DINERS: { id: CastId; face: FaceId }[] = [
  { id: "onca", face: "shock" },
  { id: "pombo", face: "dreamy" },
  { id: "caramelo", face: "cry" },
];
const SUS: CastId = "pombo";
const BEATS = ["3", "2", "1", "Já!"];
const BEAT_MS = 750;

/* 8. Three, two, one: everybody at once, and one of them has no idea why. */
export function ThreeTwoOne() {
  /** -1 before the count, BEATS.length once everybody is holding a face. */
  const [beat, setBeat] = useState(-1);
  const [vote, setVote] = useState<CastId | null>(null);
  const isCounting = beat >= 0 && beat < BEATS.length;
  const isHeld = beat >= BEATS.length;
  const isCaught = vote === SUS;

  useEffect(() => {
    if (!isCounting) return;
    const isNow = beat === BEATS.length - 1;
    playSfx(isNow ? "spotlight" : "tickUrgent");
    buzz(isNow ? 120 : 20);
    const timer = setTimeout(() => setBeat(beat + 1), BEAT_MS);
    return () => clearTimeout(timer);
  }, [beat, isCounting]);

  return (
    <Frame
      title="Modo Três, dois, um!"
      line={
        isCaught
          ? "Pegou! O SUS só sabia que era careta, e inventou uma na hora."
          : vote
            ? "Essa é cara de quem viu a conta, sim. Tenta outra vez."
            : isHeld
              ? "Alguém ali não leu a ordem. Toque em quem destoou."
              : isCounting
                ? "Olhos na mesa..."
                : "A ordem vale para todo mundo, e o gesto é ao vivo. Toque para contar."
      }
    >
      {isCaught ? <GreenGlow /> : null}
      <p className="absolute inset-x-3 top-3 z-1 mx-auto w-fit -rotate-1 rounded-paper bg-paper px-3 py-1.5 text-center text-lg font-bold leading-tight text-ink shadow-[0_0.15rem_0_var(--color-paper-deep)] lg:text-2xl">
        Faça cara de quem viu a conta
      </p>
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {DINERS.map(({ id, face }, index) => (
          <li key={id} className="w-1/3 max-w-40 lg:max-w-44 lg:[@media(max-height:52rem)]:max-w-32">
            <button
              type="button"
              disabled={!isHeld}
              aria-label={`Votar em quem fez ${FACES[face]}`}
              aria-pressed={vote === id}
              onClick={() => {
                playSfx(id === SUS ? "guessRight" : "ballotDrop");
                buzz(id === SUS ? [20, 40, 60] : 14);
                setVote(id);
              }}
              className="block w-full"
            >
              <span className="mx-auto mb-1 block size-15 sm:size-18 lg:size-24 lg:[@media(max-height:52rem)]:size-15">
                {isHeld || beat === BEATS.length - 1 ? (
                  <m.span className="block" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: vote === id ? 6 : 0 }} transition={{ ...POP, delay: index * 0.04 }}>
                    <FaceMask face={face} className="size-full" />
                  </m.span>
                ) : null}
              </span>
              <Puppet seed={id} pose={vote === id ? "flagra" : "base"} eager sizes="(min-width: 64rem) 176px, 160px" />
            </button>
          </li>
        ))}
      </ul>
      <Counter />
      {isHeld ? null : (
        <button type="button" aria-label="Começar a contagem" aria-disabled={isCounting} onClick={() => !isCounting && setBeat(0)} className="absolute inset-0 grid place-items-center">
          <AnimatePresence initial={false}>
            {isCounting ? (
              <m.span
                key={beat}
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.12 } }}
                transition={POP}
                className={cn("display display-shadow col-start-1 row-start-1 text-[9rem] leading-none lg:text-[12rem]", ["text-mint", "text-tungsten", "text-tomato", "text-paper"][beat])}
              >
                {BEATS[beat]}
              </m.span>
            ) : (
              <m.span key="play" exit={{ scale: 0.6, opacity: 0 }} className="felt felt-tomato display col-start-1 row-start-1 px-6 py-3 text-3xl text-ink">
                Contar
              </m.span>
            )}
          </AnimatePresence>
        </button>
      )}
    </Frame>
  );
}
