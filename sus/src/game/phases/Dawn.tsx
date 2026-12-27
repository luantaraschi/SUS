"use client";

import { useRef } from "react";
import { DAWN } from "../../../convex/game/gazette";
import { playSfx, say } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Gazette } from "../city/Gazette";
import { Street, Sunrise } from "../city/Sky";
import { useRound } from "../GameProvider";
import { PeekSecret } from "./opening/PeekSecret";
import { EASE_FALL, play, thump } from "./table/fx";

const FALL_MS = DAWN.landAt - DAWN.paperAt;

/** Sun up, paper down. It lands closed, and only opens when the server says what is in it. */
export function Dawn() {
  const { round, my, me } = useRound();
  const city = round.city!;
  const step = useTimeline(round.phaseStartedAt, [120, DAWN.paperAt, DAWN.landAt, DAWN.revealAt, DAWN.rumorAt]);
  const paper = city.papers.find((entry) => entry.night === city.night);
  const isOpen = step >= 4 && paper !== undefined;
  const roll = useRef<HTMLDivElement>(null);
  const isLost = paper?.lostId === me.id;

  useBeats(round.phaseStartedAt, [
    {
      at: DAWN.paperAt,
      run: () =>
        void play(
          roll.current,
          [
            { transform: "translate3d(18vw, -110dvh, 0) rotate(-250deg)", easing: EASE_FALL },
            { transform: "translate3d(0, 0, 0) rotate(-4deg)" },
          ],
          { duration: FALL_MS },
        ),
    },
    {
      at: DAWN.landAt,
      run: () => {
        stage.shake();
        thump(roll.current, 0.09);
        playSfx("ballotDrop");
        buzz(25);
      },
    },
    { at: DAWN.revealAt, run: () => playSfx("answerFlip") },
    { at: DAWN.revealAt + 450, run: () => paper && say(paper.lostId ? "cityLost" : "cityCalm") },
  ]);

  return (
    <div className="relative isolate mx-auto flex h-full max-w-3xl flex-col items-center justify-center-safe gap-3 px-3 pb-3 short:max-w-none short:flex-row short:gap-4 short:px-6">
      <div className="fixed inset-0 -z-1">
        <Sunrise up={step >= 1} />
        <Street />
      </div>
      <div className="relative grid w-full place-items-center short:max-w-xl">
        {isOpen ? (
          <Gazette
            paper={paper}
            showRumor={step >= 5}
            className="w-full origin-center transition-[transform,opacity] duration-450 ease-pop starting:scale-x-15 starting:scale-y-60 starting:-rotate-4 motion-reduce:transition-none"
          />
        ) : (
          <div ref={roll} className={cn("paper w-[min(62vw,19rem)] -rotate-4 px-5 py-4 text-center short:w-64", step < 2 && "invisible")}>
            <p className="display border-b-4 border-double border-ink pb-1 text-4xl">O Fuxico</p>
            <p className="pt-2 text-lg font-semibold">Saiu quentinho!</p>
          </div>
        )}
      </div>
      <div
        inert={!isOpen}
        className={cn("flex w-full max-w-xl items-center justify-center gap-3 transition-opacity delay-300 duration-500 short:w-56 short:flex-col", !isOpen && "opacity-0")}
      >
        <p role={isLost ? "status" : undefined} className="display-shadow min-w-0 max-w-72 text-lg font-semibold leading-tight">
          {isLost ? "Foi você! Agora é fantasma: vê tudo, assombra e não conta nada." : my.city?.isGhost ? "Mais um dia na cidade dos vivos." : "O envelope pode ter novidade. Confira escondido."}
        </p>
        {my.city?.isGhost ? null : <PeekSecret />}
      </div>
    </div>
  );
}
