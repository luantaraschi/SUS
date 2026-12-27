"use client";

import { useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { useRound } from "../GameProvider";
import { PeekSecret } from "../phases/opening/PeekSecret";
import { CallVote } from "../phases/table/CallVote";
import { ArchiveButton, Chronicle } from "./Chronicle";
import { Gazette } from "./Gazette";
import { HauntButton } from "./HauntButton";

const QUESTIONS = [
  "Quem dormiu bem demais?",
  "Quem já acordou com álibi pronto?",
  "Quem está quieto demais?",
  "Quem quer votar com pressa?",
  "Quem defendeu quem ontem?",
  "Quem ganhou com esse sumiço?",
];

/** The day: this morning's paper on the table, the older ones next to it, and the talk out loud. */
export function CityTalk() {
  const { round, my } = useRound();
  const city = round.city!;
  const paper = city.papers.find((entry) => entry.night === city.night);
  const isGhost = my.city?.isGhost ?? false;
  const isIn = useTimeline(round.phaseStartedAt, [150]) > 0;
  const hasPast = city.papers.length + city.days.length > 1;
  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-2 px-3 pb-2 sm:px-6 lg:px-16 short:gap-1">
      <h2 className="display display-shadow shrink-0 pt-1 text-center text-[clamp(1.7rem,8vw,3.6rem)] lowdesk:hidden">
        {isGhost ? "Você sabe. Mas não conta." : QUESTIONS[(round.number + city.night) % QUESTIONS.length]}
      </h2>
      <div
        className={cn(
          "no-scrollbar mask-[linear-gradient(transparent,#000_0.5rem,#000_calc(100%-1.5rem),transparent)] grid min-h-0 flex-1 content-center-safe gap-3 overflow-y-auto overscroll-contain px-1 pb-5 pt-2 transition-[transform,opacity] duration-500 ease-stage motion-reduce:transition-none",
          !isIn && "translate-y-8 opacity-0",
          hasPast && "sidebyside:grid-cols-[1.35fr_1fr] sidebyside:items-start",
        )}
      >
        {paper ? <Gazette paper={paper} isBrief className="-rotate-[0.4deg] mx-auto w-full max-w-3xl" /> : null}
        {hasPast ? (
          <section aria-label="Jornais de ontem" className="paper mx-auto w-full max-w-3xl rotate-[0.3deg] px-4 pb-4 pt-3">
            <Chronicle skipToday />
          </section>
        ) : null}
      </div>
      <div className="mx-auto w-full max-w-xl shrink-0">
        <CallVote>
          {isGhost ? <HauntButton className="flex-1" /> : <PeekSecret />}
          {hasPast ? <ArchiveButton className="min-h-16" /> : null}
        </CallVote>
      </div>
    </div>
  );
}
