"use client";

import * as m from "motion/react-m";
import { useEffect, useMemo, useRef } from "react";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { CastMember } from "@/game/CastMember";
import { Ledge } from "@/game/CastRow";
import { useRound } from "@/game/GameProvider";
import { PromptSign } from "@/game/letter/PromptSign";
import { modeInfo } from "@/game/modes";
import { useLives } from "@/game/useLives";
import { QuizReading } from "@/game/quiz/QuizReading";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { useMaterial, type Line } from "./table/material";
import { useScreen } from "./table/seats";
import { answerSize } from "./table/text";

/** Keep in step with `reveal` in convex/game/modes/shared.ts. */
const FIRST_AT = 2600;
const EVERY = 2400;
/** The puppet stands up holding a folded paper; then the paper turns. */
const FLIP_AFTER = 420;

export function Reveal() {
  return useRound().round.quiz ? <QuizReading /> : <OneByOne />;
}

/** One question for the whole round: each answer gets the stage for itself. */
function OneByOne() {
  const { round, room, me, player } = useRound();
  const { lines } = useMaterial();
  const livesOf = useLives();
  const startedAt = round.phaseStartedAt;

  const marks = useMemo(
    () => lines.flatMap((_, index) => [FIRST_AT + index * EVERY, FIRST_AT + index * EVERY + FLIP_AFTER]),
    [lines],
  );
  const step = useTimeline(startedAt, marks);
  const index = Math.ceil(step / 2) - 1;
  const isOpen = step > 0 && step % 2 === 0;
  const current = lines[index];
  const told = lines.slice(0, Math.max(0, index));
  // The blank already cost a life on the server. On stage the bulb goes when the paper turns.
  // Unless nobody who wrote is still here: then a blank costs nothing.
  const lives = current && livesOf(current.id);
  const costsLife = (id: string) => round.lives?.some((entry) => entry.playerId === id && entry.lost !== null) ?? false;
  const isBurnt = isOpen && current.said.length === 0 && costsLife(current.id);
  // Wide screens put the read answers in the two wings, all of them in sight.
  const { width, height } = useScreen();
  const isWide = width >= 1024;
  // Lying down there is no height for a sign on top: it goes over the answers already read.
  const sign = round.prompt ? <PromptSign prompt={round.prompt} slim className="mx-auto max-w-2xl shrink-0 px-3 pt-1 lg:-mb-4 short:mb-0 short:px-0" /> : null;
  const isBeside = height <= 480 && !isWide;
  const half = Math.ceil(lines.length / 2);

  useBeats(
    startedAt,
    lines.map((line, at) => ({
      at: FIRST_AT + at * EVERY + FLIP_AFTER,
      run: () => {
        if (line.said.length > 0) return playSfx("answerFlip");
        if (!costsLife(line.id)) return playSfx("laugh");
        playSfx("bulbPop");
        stage.shake();
        buzz([20, 30, 60]);
      },
    })),
  );

  return (
    <div className="flex h-full flex-col">
      {isBeside ? null : sign}
      <div className="@container-size relative mx-auto min-h-0 w-full max-w-7xl flex-1">
        <div
          className={cn(
            "grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] px-4 sm:px-12",
            "short:grid-cols-[repeat(2,minmax(0,1fr))] short:grid-rows-1 short:gap-4",
            "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)_minmax(0,1fr)] lg:grid-rows-1 lg:gap-8 lg:px-20",
          )}
        >
          {isBeside && sign ? (
            <div className="flex min-h-0 min-w-0 flex-col">
              {sign}
              <Told lines={told} className="flex-1" />
            </div>
          ) : (
            <Told lines={isWide ? told.slice(0, half) : told} />
          )}
          <div className="relative flex min-h-0 min-w-0 flex-col justify-end short:order-first">
            {current ? (
              <TurnedPaper key={current.id} line={current} isOpen={isOpen} />
            ) : (
              <div className="absolute inset-x-0 bottom-[30cqh] flex flex-col items-center gap-3 text-center lg:bottom-[42cqh] short:bottom-[45cqh]">
                <p className="display display-shadow text-6xl sm:text-8xl short:text-5xl">Hora de ler</p>
                <p className={cn("max-w-xs text-lg text-sand sm:max-w-md sm:text-xl", round.prompt && "text-balance")}>
                  {modeInfo(room.modeId).revealTeaser}
                </p>
              </div>
            )}

            <div className="relative flex h-[clamp(6.5rem,27cqh,15rem)] items-end lg:justify-center lg:h-[clamp(8rem,38cqh,19rem)] short:h-[34cqh]">
              <div className="relative z-1 aspect-square h-full shrink-0">
                  {current && player(current.id) ? (
                    <m.div
                      key={current.id}
                      initial={{ y: "55%" }}
                      animate={{ y: 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 19 }}
                      className="absolute inset-x-0 bottom-0"
                    >
                      <CastMember
                        player={player(current.id)!}
                        isMe={current.id === me.id}
                        eager
                        pose={isOpen && current.said.length === 0 ? "flagra" : "base"}
                        talking={isOpen && current.said.length > 0}
                        dim={isBurnt}
                        lives={lives && { ...lives, left: lives.left + (costsLife(current.id) && !isBurnt ? 1 : 0), popping: isBurnt }}
                        sizes="300px"
                        className="-mb-1"
                      />
                    </m.div>
                  ) : null}
              </div>
              <Queue lines={lines.slice(index + 1)} isWaiting={!current} />
            </div>
          </div>
          {isWide ? <Told lines={told.slice(half)} /> : null}
        </div>
      </div>
      <Ledge />
      <p aria-live="polite" className="sr-only">
        {current && isOpen ? `${current.name}: ${current.said[0] ?? current.silence}${isBurnt ? ", menos uma vida" : ""}` : ""}
      </p>
    </div>
  );
}

/** Folded first, then turned towards the table. Its corner points at whoever wrote it. */
function TurnedPaper({ line, isOpen }: { line: Line; isOpen: boolean }) {
  const answer = line.said[0];
  return (
    <div className="mb-3 flex h-[clamp(8.5rem,30cqh,13rem)] items-end perspective-[60rem] lg:mb-5 lg:h-auto lg:justify-center short:mb-2 short:h-auto">
      <div
        aria-hidden
        className={cn(
          "relative min-w-36 max-w-full origin-bottom-left lg:origin-bottom transform-3d transition-transform duration-500 ease-pop motion-reduce:transition-none",
          "starting:translate-y-16 starting:scale-75 motion-reduce:starting:translate-y-0",
          isOpen ? "rotate-x-0 -rotate-z-1" : "rotate-x-180 rotate-z-2",
        )}
      >
        <div className="paper backface-hidden px-5 py-4 sm:px-8 sm:py-7 short:px-4 short:py-3">
          <p
            className={cn(
              "display wrap-anywhere",
              answer ? answerSize(answer.length) : "text-4xl text-ink/65 sm:text-6xl short:text-3xl",
            )}
          >
            {answer ?? line.silence}
          </p>
        </div>
        <div className="paper absolute inset-0 rotate-x-180 backface-hidden [--color-paper:#ecd6ad]">
          <span className="absolute inset-x-0 top-1/2 h-px bg-ink/15" />
        </div>
      </div>
    </div>
  );
}

/** Answers already read, like credits rolling up. The newest one stays in view. */
function Told({ lines, className }: { lines: Line[]; className?: string }) {
  const { me, player } = useRound();
  const list = useRef<HTMLOListElement>(null);
  const count = lines.length;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [count]);

  return (
    <ol
      ref={list}
      tabIndex={count > 0 ? 0 : -1}
      aria-label="Respostas já lidas"
      className={cn(
        "no-scrollbar flex min-h-0 min-w-0 flex-col overflow-y-auto overscroll-contain pb-3 pr-6 pt-8 *:not-last:mb-3 *:first:mt-auto",
        "mask-[linear-gradient(transparent,#000_2rem)] lg:pr-0 lg:pt-[7cqh] lg:mask-none lg:*:not-last:mb-5 lg:*:first:mt-0",
        className,
      )}
    >
      {lines.map((line) => {
        const who = player(line.id);
        return (
          <li key={line.id} className="flex items-start gap-3">
            <span className="w-11 shrink-0 lg:w-14">
              {who ? <CastMember player={who} isMe={line.id === me.id} showName={false} sizes="56px" /> : null}
            </span>
            <p className="min-w-0 flex-1 pt-1 text-lg leading-snug wrap-anywhere transition-opacity delay-150 duration-500 starting:opacity-0 lg:text-xl">
              <span className="display mr-2 text-xl text-tungsten lg:text-2xl">{line.name}</span>
              <span className={cn(line.said.length === 0 && "italic text-sand")}>{line.said[0] ?? line.silence}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/** Everybody still holding a folded paper, in line at the wing. */
function Queue({ lines, isWaiting }: { lines: Line[]; isWaiting: boolean }) {
  const { me, player } = useRound();
  return (
    <ul
      aria-label="Quem ainda não foi lido"
      className={cn("flex min-w-0 flex-1 items-end justify-end", isWaiting ? "absolute inset-x-0 bottom-0 justify-center" : "lg:absolute lg:bottom-0 lg:left-[calc(50%+7.5rem)] lg:-right-24")}
    >
      {lines.map((line) => {
        const who = player(line.id);
        if (!who) return null;
        return (
          <li key={line.id} className="w-14 min-w-0 lg:w-20">
            <div className={cn("w-14 transition-[filter] duration-500 lg:w-20", !isWaiting && "brightness-45")}>
              <CastMember
                player={who}
                isMe={line.id === me.id}
                showName={false}
                sizes="80px"
                className="-mb-1"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
