"use client";

import { LayoutGroup } from "motion/react";
import { useState } from "react";
import { playSfx, say } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { PODIUM_CUE } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { useGame } from "./GameProvider";
import { Bulbs } from "./lives/Bulbs";
import { modeInfo } from "./modes";
import { Crates } from "./phases/finale/Crates";
import { EncoreBar } from "./phases/finale/EncoreBar";
import { Playbill } from "./phases/finale/Playbill";
import { fitClass } from "./phases/finale/people";
import { scoreText, speechOf, standingsOf, stepsOf } from "./phases/finale/standings";
import { SocialLayer } from "./social/SocialLayer";

const STEP_MS = 1050;
const FIRST_MS = 700;
/** Matches the closing hit of drumroll.mp3. */
const ROLL_MS = 2420;

/** Curtain call. Everyone lands here at their own time, so the clock is local. */
export function Podium() {
  const game = useGame();
  const { match, players, departed, me } = game;
  useDirector(PODIUM_CUE, "podium", null);

  const [startedAt] = useState(() => Date.now() + 350);
  const standings = match ? standingsOf(match, [...players, ...(departed ?? [])]) : [];
  const steps = stepsOf(standings);
  const { secret, isKnockout = false } = modeInfo(game.room.modeId);
  const speech = speechOf(standings, isKnockout, me.id);
  const isLastStanding = isKnockout && standings.filter((entry) => entry.score > 0).length === 1;
  // The winner waits for the drum, however many crates came before.
  const winnerAt = Math.max(ROLL_MS + 300, FIRST_MS + (steps.length - 1) * STEP_MS + 500);
  const marks = [...steps.slice(1).map((_, index) => FIRST_MS + index * STEP_MS), winnerAt];
  const shown = useTimeline(startedAt, marks, Date.now);
  const isOver = shown >= marks.length;

  useBeats(startedAt, [
    ...marks.slice(0, -1).map((at) => ({
      at,
      run: () => {
        playSfx("podiumStep");
        buzz(25);
      },
    })),
    { at: 0, run: () => say("podium") },
    { at: winnerAt - ROLL_MS, run: () => playSfx("drumroll", { gain: 0.7 }) },
    {
      at: winnerAt,
      run: () => {
        playSfx("podiumStep");
        playSfx("winSting");
        playSfx("confetti");
        stage.shake();
        buzz([60, 40, 60, 40, 180]);
        stage.burst("confetti", { amount: 130, y: window.innerHeight * 0.25 });
      },
    },
    { at: winnerAt + 500, run: () => playSfx("applause") },
    { at: winnerAt + 700, run: () => isLastStanding && say("lastStanding") },
    ...[700, 1500, 2500].map((after, index) => ({
      at: winnerAt + after,
      run: () => stage.burst("confetti", { amount: 45, x: window.innerWidth * (index % 2 ? 0.82 : 0.18) }),
    })),
  ], Date.now);

  if (!match) return null;
  const title = isOver ? speech.title : isKnockout ? "E a última luz é..." : "E a noite é de...";

  return (
    <LayoutGroup>
      <main className="flex h-dvh flex-col overflow-hidden sidebyside:grid sidebyside:grid-cols-[1.35fr_1fr] sidebyside:grid-rows-[minmax(0,1fr)_auto] sidebyside:gap-x-8 sidebyside:px-[max(2rem,calc(50vw-46rem))] short:grid-cols-2 short:pr-18 short:gap-x-4">
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain sidebyside:contents">
          <section
            aria-labelledby="podium-title"
            className="flex h-[calc(100%-4.5rem)] min-h-[21rem] flex-col sidebyside:row-span-2 sidebyside:h-auto sidebyside:min-h-0"
          >
            <header className="shrink-0 px-13 pt-[max(1.1rem,4.4dvh,env(safe-area-inset-top))] text-center sidebyside:px-4 sidebyside:pt-[9dvh] short:pt-3" aria-live="polite">
              <h1
                id="podium-title"
                className={cn("display display-shadow text-balance", fitClass(title.length > 20 ? 14 : title.length - 2), "short:text-4xl", isKnockout && "max-[22.4rem]:text-[1.75rem] short:text-3xl")}
              >
                {title}
              </h1>
              <p
                className={cn(
                  "mt-1 min-h-7 text-lg font-medium text-sand transition-opacity duration-500 sm:text-xl short:mt-0 short:text-base",
                  !isOver && "opacity-0",
                  isKnockout && "text-balance",
                )}
              >
                {!isOver
                  ? ""
                  : isKnockout
                    ? // Longer than the others: if it has to break, it is at the comma.
                      speech.note.match(/[^,]+,?/g)?.map((part) => <span key={part} className="inline-block whitespace-pre-wrap">{part}</span>)
                    : speech.note}
              </p>
            </header>
            <div className="min-h-0 flex-1 [container-type:size]">
              <Crates
                steps={steps}
                shown={shown}
                isOver={isOver}
                scoreOf={
                  isKnockout
                    ? (standing) =>
                        standing.score > 0 ? <Bulbs left={standing.score} total={game.room.settings.lives} className="mt-1 inline-block text-lg sm:text-2xl" /> : <span className="-mx-1 block whitespace-nowrap text-sm tracking-tight sm:text-base">{scoreText(standing, true)}</span>
                    : undefined
                }
              />
            </div>
          </section>
          <div className="px-4 pb-6 pt-4 sidebyside:no-scrollbar sidebyside:col-start-2 sidebyside:row-start-1 sidebyside:min-h-0 sidebyside:self-center sidebyside:max-h-full sidebyside:overflow-y-auto sidebyside:px-1 sidebyside:pt-[12dvh] short:pt-3 sidebyside:mask-b-from-92%">
            {isOver ? (
              <Playbill
                awards={match.awards}
                standings={standings}
                players={players}
                meId={me.id}
                secret={secret}
                isKnockout={isKnockout}
                className="mx-auto max-w-xl"
              />
            ) : null}
          </div>
        </div>
        <div className="relative z-1 bg-ink/90 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 sidebyside:col-start-2 sidebyside:row-start-2 sidebyside:bg-transparent sidebyside:px-1 sidebyside:pb-8 short:pb-3 sidebyside:pt-4 short:pt-0">
          <EncoreBar match={match} />
        </div>
      </main>
      <SocialLayer className="right-3 sm:right-5" />
    </LayoutGroup>
  );
}
