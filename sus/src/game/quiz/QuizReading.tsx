"use client";

import * as m from "motion/react-m";
import { useEffect, useMemo, useRef } from "react";
import { READING } from "../../../convex/game/quiz";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { CastMember } from "../CastMember";
import { useRound } from "../GameProvider";
import { PeekSecret } from "../phases/opening/PeekSecret";
import { CallVote } from "../phases/table/CallVote";
import { prefersCalm } from "../phases/table/fx";
import { useQuiz } from "./useQuiz";

/**
 * All the answers to one question, dealt fast on the same clock as the server
 * and then left up, to be compared.
 */
export function QuizReading() {
  const { round, me, player, my } = useRound();
  const { current } = useQuiz();
  const answers = useMemo(() => current?.answers ?? [], [current]);
  const marks = useMemo(() => answers.map((_, index) => READING.firstAt + index * READING.every), [answers]);
  const shown = useTimeline(round.phaseStartedAt, marks);
  const list = useRef<HTMLUListElement>(null);
  const isCrowded = answers.length > 6;
  // Two columns on a phone only fit short answers made of short words.
  const isWordy = answers.some(({ text }) => text && (text.length > 24 || text.split(" ").some((word) => word.length > 9)));

  useBeats(
    round.phaseStartedAt,
    answers.map(({ text }, index) => ({ at: marks[index], run: () => playSfx(text ? "answerFlip" : "laugh", { gain: text ? 1 : 0.6 }) })),
  );

  // Small phones with a full table: keep the newest paper in sight.
  useEffect(() => {
    list.current?.children[shown - 1]?.scrollIntoView({ block: "nearest", behavior: prefersCalm() ? "auto" : "smooth" });
  }, [shown]);

  if (!current) return null;
  const canSee = my.role === "crew" || my.role === "impostor";
  const newest = answers[shown - 1];
  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-2.5 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-5 sm:px-6 sm:pb-6 short:grid short:grid-cols-[2fr_3fr] short:grid-rows-[1fr_auto] short:gap-x-4 short:gap-y-1">
      <m.div
        initial={{ y: -60, rotate: -3, opacity: 0 }}
        animate={{ y: 0, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        className="felt felt-velvet mx-auto w-full max-w-3xl shrink-0 px-6 py-3 text-center [--radius-felt:0.7rem] sm:py-5 short:self-center short:px-4 short:py-2"
      >
        <h2 className="display display-shadow text-[1.6rem] leading-none text-paper text-balance wrap-anywhere sm:text-5xl short:text-xl">{current.text}</h2>
      </m.div>

      <ul
        ref={list}
        aria-label="Respostas"
        className={cn(
          "no-scrollbar mx-auto grid min-h-0 w-full flex-1 content-start gap-2 overflow-y-auto overscroll-contain px-1 pb-2 pt-1 sm:[align-content:safe_center] sm:gap-3 short:row-span-2 short:[align-content:safe_center] short:gap-1.5",
          isCrowded ? cn("sm:grid-cols-2 lg:grid-cols-3", !isWordy && "grid-cols-2") : "max-w-4xl sm:grid-cols-2 short:grid-cols-1",
          isCrowded && cn("short:content-start", isWordy ? "short:grid-cols-1" : "short:grid-cols-2"),
        )}
      >
        {answers.map(({ playerId, text }, index) => {
          const who = player(playerId);
          const isOpen = index < shown;
          return (
            <li key={playerId} className={cn("flex min-w-0 items-end gap-1.5", !isCrowded && "gap-3")}>
              <span className={cn("w-11 shrink-0 sm:w-16 short:w-9", !isCrowded && "w-15 sm:w-20")}>
                {who ? (
                  <CastMember player={who} isMe={playerId === me.id} showName={false} talking={newest?.playerId === playerId} pose={isOpen && !text ? "flagra" : "base"} dim={!isOpen} sizes="80px" />
                ) : null}
              </span>
              <div
                aria-hidden={!isOpen}
                className={cn(
                  "paper min-w-0 flex-1 origin-bottom-left px-2.5 py-1.5 transition-[opacity,transform] duration-350 ease-pop motion-reduce:transition-none sm:px-4 sm:py-2.5 short:px-2.5 short:py-1",
                  !isOpen && "translate-y-4 -rotate-6 scale-60 opacity-0",
                )}
              >
                <p className="truncate text-sm font-semibold leading-tight text-ink/75 sm:text-base">{who?.name ?? "Quem saiu"}</p>
                <p
                  className={cn(
                    "font-semibold leading-[1.15] wrap-anywhere",
                    isCrowded ? "text-base sm:text-xl" : "text-xl sm:text-2xl",
                    "short:text-base",
                    !text && "font-medium italic text-ink/70",
                  )}
                >
                  {text ?? "Em branco"}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mx-auto w-full max-w-xl shrink-0">
        <CallVote quiet>{canSee ? <PeekSecret /> : null}</CallVote>
      </div>
      <p aria-live="polite" className="sr-only">
        {newest ? `${player(newest.playerId)?.name ?? "Quem saiu"}: ${newest.text ?? "em branco"}` : ""}
      </p>
    </div>
  );
}
