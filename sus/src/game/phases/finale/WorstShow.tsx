"use client";

import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import type { LossReason, PlayerId, RoundView, VerdictView } from "../../../../convex/game/types";
import { duck, playSfx, say, setMusic } from "@/director/audio";
import { serverNow, useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, Puppet, stage } from "@/stage";
import { useRound } from "../../GameProvider";
import { Bulbs } from "../../lives/Bulbs";
import { nameOf, someone } from "./people";
import { useBooth } from "./useBooth";
import { Count, Counter, Ellipsis, leadersOf, Vacant, type Act } from "./VerdictShow";

/** The breaker in lightsOut.mp3 falls 450 ms in; the roll closes 2420 ms in. */
const BREAKER_MS = 450;
const ROLL_MS = 2420;
/** Long enough for the answer to arrive from the server while it is dark. */
const DARK_MS = 1000;
/** After the answer: the name is read first, and then the light goes. */
const POP_MS = 650;
const COMMENT_MS = 1500;
const STALE_MS = 1500;

/** Counted back from the answer. The light slows down as it runs out of people. */
const HOPS = [3300, 3120, 2940, 2760, 2570, 2370, 2150, 1910, 1640, 1330, 960, 520];

/**
 * The ballot of the modes with lives. Same ceremony as the other verdict, with
 * another question: whose was the worst one. The answer is read alone, in the
 * dark, and when the light comes back somebody is behind it, losing a bulb.
 */
export function WorstShow({ verdict, startedAt }: { verdict: VerdictView; startedAt: number }) {
  const game = useRound();
  const { round, me } = game;
  const { ballots, accusedId, how, timeline } = verdict;
  const { firstBallotAt, ballotEvery, suspenseAt, revealAt } = timeline;
  const total = ballots.length;
  const answerAt = revealAt + DARK_MS;
  const isLot = accusedId !== null && how === "lot";
  // With nothing to read out, the scene opens on what it is about.
  const opensAt = total === 0 && accusedId !== null ? 0 : suspenseAt;

  const step = useTimeline(startedAt, [
    ...ballots.map((_, index) => firstBallotAt + index * ballotEvery),
    opensAt,
    revealAt - BREAKER_MS,
    revealAt,
    answerAt,
    answerAt + POP_MS,
    answerAt + COMMENT_MS,
  ]);
  const read = Math.min(step, total);
  const after = step - total;
  // The clock may get to the answer before the answer gets to the phone.
  const isLit = after > 3 && verdict.isRevealed !== false;
  const act: Act = isLit ? "answer" : after > 0 ? (["hush", "dimming", "dark"] as const)[Math.min(after, 3) - 1] : read > 0 ? "count" : "urn";
  const closing = act !== "urn" && act !== "count";
  const hasPopped = isLit && after > 4;
  const hasComment = isLit && after > 5;

  // Until the answer is out the server says nothing of the loss, and neither does this.
  const seat = round.lives?.find((entry) => entry.playerId === accusedId);
  const isLoss = isLit && Boolean(seat?.lost);
  const left = seat ? seat.left + (isLoss && !hasPopped ? 1 : 0) : 0;
  const isOut = isLoss && seat?.left === 0;
  const tied = isLot ? tiedIn(round, ballots) : [];

  useBeats(startedAt, [
    { at: firstBallotAt - 700, run: () => total > 0 && playSfx("ballotDrop") },
    ...ballots.map((_, index) => ({
      at: firstBallotAt + index * ballotEvery,
      run: () => {
        const weight = total > 1 ? index / (total - 1) : 1;
        playSfx("ballotReveal", { gain: 0.55 + weight * 0.75, rate: 1.06 - weight * 0.14 });
        buzz(12 + Math.round(weight * 34));
        if (index === total - 1 && total > 1) stage.shake();
      },
    })),
    { at: suspenseAt, run: () => duck(answerAt - suspenseAt) },
    { at: revealAt - ROLL_MS, run: () => !isLot && accusedId !== null && playSfx("drumroll") },
    { at: revealAt - BREAKER_MS, run: () => !isLot && playSfx("lightsOut") },
    ...HOPS.map((before, index) => ({
      at: answerAt - before,
      run: () => isLot && playSfx("tick", { gain: 0.8 + index * 0.06, rate: 1.15 - index * 0.03 }),
    })),
  ]);

  // The loss only leaves the server at `revealAt`, so these wait for it.
  const pop = useRef(() => {});
  useEffect(() => {
    pop.current = () => {
      if (!isLoss) return playSfx("applause");
      playSfx("bulbPop");
      stage.shake();
      buzz(isOut ? [90, 50, 220] : [70, 40, 120]);
    };
  });
  const line = isOut ? "eliminated" : isLoss ? "bulbOut" : accusedId ? null : "spared";
  useEffect(() => {
    // Somebody who reloads afterwards sees the answer, without the fanfare.
    if (!isLit || serverNow() - startedAt - answerAt > STALE_MS) return;
    playSfx("spotlight");
  }, [isLit, startedAt, answerAt]);
  useEffect(() => {
    if (!hasPopped || serverNow() - startedAt - answerAt - POP_MS > STALE_MS) return;
    pop.current();
    const timers = [
      setTimeout(() => line && say(line), 300),
      setTimeout(() => line !== "spared" && playSfx(isOut ? "gasp" : "laugh"), 800),
    ];
    return () => timers.forEach(clearTimeout);
  }, [hasPopped, line, isOut, startedAt, answerAt]);

  const scene = isLit ? "answer" : act === "dark" && !isLot ? "dark" : closing ? "hush" : "count";
  useBooth(scene, () => {
    if (scene === "count") return;
    setMusic(null);
    stage.light(scene === "dark" ? "out" : scene === "answer" && !accusedId ? "warm" : "suspense");
    stage.camera(scene === "answer" && !accusedId ? "wide" : "tight");
  });

  const isMine = accusedId === me.id;
  const words = wordsFor({
    how,
    name: accusedId ? (isMine ? "você" : nameOf(game, accusedId)) : null,
    isMine,
    isLit,
    isLoss,
    left: seat?.left ?? null,
    isLastLight: isLoss && round.lives?.filter((entry) => entry.left > 0).length === 1,
  });
  const text = round.answers.find((entry) => entry.playerId === accusedId)?.text ?? null;

  return (
    <div className="relative h-full overflow-hidden">
      {opensAt > 0 ? <Count ballots={ballots} read={read} act={act} accusedId={accusedId} taken={isLot ? tied : undefined} /> : null}

      {closing ? (
        <div className="absolute inset-0 flex flex-col justify-end">
          {isLot ? (
            <Lot tied={tied} accusedId={accusedId} isLit={isLit} hasPopped={hasPopped} left={left} isOut={isOut && hasPopped} answerAt={startedAt + answerAt} />
          ) : accusedId ? (
            <Culprit accusedId={accusedId} text={text} isLit={isLit} hasPopped={hasPopped && isLoss} left={left} isOut={isOut && hasPopped} />
          ) : null}
          <Counter>
            <p className={cn("display display-shadow whitespace-nowrap short:text-3xl", words.lead.length > 18 ? "text-[min(9.4vw,2.6rem)] sm:text-6xl" : "text-[min(11vw,3rem)] sm:text-6xl")}>{words.lead}</p>
            <div className="grid h-[clamp(4.4rem,13dvh,8rem)] place-items-center short:h-12">
              {isLit ? (
                <m.p
                  initial={accusedId ? { scale: 2.2, rotate: -8 } : { y: "35%", opacity: 0 }}
                  animate={accusedId ? { scale: 1, rotate: -2 } : { y: 0, opacity: 1 }}
                  transition={accusedId ? { type: "spring", stiffness: 480, damping: 20 } : { type: "spring", stiffness: 90, damping: 18 }}
                  className="display display-shadow whitespace-nowrap text-tungsten"
                  style={{ fontSize: `min(${Math.min(22, 170 / words.answer.length).toFixed(1)}vw, 11dvh, 7.5rem)` }}
                >
                  {words.answer}
                </m.p>
              ) : (
                <Ellipsis />
              )}
            </div>
            <p
              aria-hidden={!hasComment}
              className={cn("min-h-7 text-lg font-medium text-sand transition-opacity duration-500 sm:text-xl short:text-base", !hasComment && "opacity-0")}
            >
              {words.comment}
            </p>
          </Counter>
        </div>
      ) : null}

      {/* The four switches before the main breaker: the room goes in steps. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 bg-ink opacity-0",
          act === "dimming" && !isLot && "opacity-80 transition-opacity duration-450 ease-[steps(4,end)]",
        )}
      />
      <p aria-live="assertive" className="sr-only">
        {isLit ? `${words.lead} ${words.answer} ${text && how === "vote" ? `A resposta era ${text}. ` : ""}${words.comment}` : ""}
      </p>
    </div>
  );
}

function wordsFor(input: {
  how: LossReason | null;
  name: string | null;
  isMine: boolean;
  isLit: boolean;
  isLoss: boolean;
  left: number | null;
  isLastLight: boolean;
}) {
  const { how, name, isMine, isLit, isLoss, left, isLastLight } = input;
  if (!name) return { lead: "Quem deu o pior foi", answer: "ninguém!", comment: "Sem voto, ninguém perde vida." };
  const lead = how === "lot" ? (isLit ? "A sorte apagou" : "Três empates. Sorteio!") : how === "blank" ? "Deu branco em" : "Quem deu o pior foi";
  return { lead, answer: `${name}!`, comment: comment() };

  function comment() {
    if (left === null) return "E nem ficou para ver o estouro.";
    if (!isLoss) return "Última luz da casa: fica acesa.";
    if (isLastLight) return "E no palco só sobrou uma luz.";
    if (left === 0) return isMine ? "Era a sua última. Você vai pro júri." : "Era a última. Vai pro júri.";
    if (left === 1) return isMine ? "Só resta uma lâmpada. Capricha!" : "Só resta uma lâmpada.";
    return isMine ? `Você ainda tem ${left} lâmpadas.` : `Ainda restam ${left} lâmpadas.`;
  }
}

/** Who the lot is drawn between. The server knows; the table can work it out. */
function tiedIn(round: RoundView, ballots: VerdictView["ballots"]): PlayerId[] {
  const duelists = round.duel?.playerIds ?? [];
  if (ballots.length > 0) return duelists.filter((id) => leadersOf(ballots).includes(id));
  const blanks = duelists.filter((id) => !round.answers.find((entry) => entry.playerId === id)?.text);
  return blanks.length > 1 ? blanks : duelists;
}

const POOL = "radial-gradient(closest-side, rgb(255 190 80 / 0.34), transparent)";

/** Wider than the puppet it is pinned to. */
const OVER_PUPPET = "absolute left-1/2 z-1 flex w-[min(90vw,34rem)] -translate-x-1/2 justify-center";

/** The paper is read alone. Then whoever wrote it comes up from behind the counter. */
function Culprit({
  accusedId,
  text,
  isLit,
  hasPopped,
  left,
  isOut,
}: {
  accusedId: PlayerId;
  text: string | null;
  isLit: boolean;
  hasPopped: boolean;
  left: number;
  isOut: boolean;
}) {
  const game = useRound();
  const accused = someone(game, accusedId);
  const { lives } = game.room.settings;
  return (
    <div className="relative mx-auto flex w-full max-w-[52rem] flex-col items-center short:flex-row short:items-end short:justify-center">
      <div className={cn("relative z-1 transition-opacity duration-300 short:absolute short:bottom-[52%] short:right-[calc(50%+25dvh)]", !isLit && "opacity-0")}>
        {isLit ? <Bulbs left={left} total={lives} popping={hasPopped} className="text-[min(4.4rem,8.4dvh)] short:text-[2.6rem]" /> : null}
      </div>
      <div className="relative aspect-square w-[min(96vw,45dvh)] shrink-0 translate-y-[2%] short:w-[46dvh]">
        <span aria-hidden className={cn("absolute -inset-[30%] transition-opacity duration-500", isOut ? "opacity-0" : !isLit && "opacity-60")} style={{ background: POOL }} />
        {isLit ? (
          <m.div
            data-player-id={accusedId}
            initial={{ y: "70%", scaleY: 0.8 }}
            animate={{ y: 0, scaleY: isOut ? 0.92 : 1, rotate: isOut ? -4 : 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 19 }}
            className={cn("relative origin-bottom transition-[filter] duration-700", isOut && "brightness-55 saturate-60")}
          >
            {accused ? <Puppet seed={accused.avatar.seed} imageUrl={accused.avatar.imageUrl} eager pose={hasPopped ? "flagra" : "base"} sizes="500px" /> : <Vacant />}
          </m.div>
        ) : null}
        {/* Two of them: they trade places while the stage is dark, and on the chest
            there is only room for the answer. */}
        {isLit ? (
          <m.div
            initial={{ y: "-90%", rotate: 5 }}
            animate={{ y: 0, rotate: -2.5 }}
            transition={{ type: "spring", stiffness: 240, damping: 20 }}
            className={cn(OVER_PUPPET, "bottom-[7%] short:bottom-[22%] short:left-[92%] short:w-[33vw] short:translate-x-0 short:justify-start")}
          >
            <Slip text={text} themeClassName="hidden" />
          </m.div>
        ) : (
          <m.div
            initial={{ y: "30%", scale: 0.6, rotate: -9, opacity: 0 }}
            animate={{ y: 0, scale: 1, rotate: 1.2, opacity: 1 }}
            transition={{ type: "spring", stiffness: 240, damping: 22, opacity: { duration: 0.2 } }}
            className={cn(OVER_PUPPET, "bottom-[30%] short:bottom-[18%]")}
          >
            <Slip text={text} />
          </m.div>
        )}
      </div>
    </div>
  );
}

/** What was written, with what it was an answer to. */
export function Slip({ text, className, themeClassName }: { text: string | null; className?: string; themeClassName?: string }) {
  const { prompt } = useRound().round;
  const length = text?.length ?? 0;
  return (
    <div className={cn("paper min-w-44 px-5 pb-3 pt-2 text-center short:px-4 short:pb-2 short:pt-1.5", className)}>
      {prompt ? (
        <p className={cn("text-balance text-base font-semibold leading-tight", themeClassName)}>
          {prompt.theme}, com {prompt.letter}
        </p>
      ) : null}
      {text ? (
        <p className={cn("display mt-1 text-balance text-tomato-deep wrap-anywhere", length > 24 ? "text-2xl sm:text-3xl" : length > 12 ? "text-3xl sm:text-4xl short:text-2xl" : "text-5xl sm:text-6xl short:text-4xl")}>{text}</p>
      ) : (
        <p className="mt-1 text-lg font-semibold">
          <span className="display text-5xl text-ink/55 short:text-4xl">{prompt?.letter ?? ""}</span>
          <span aria-hidden className="mx-2 inline-block w-28 border-b-[3px] border-dashed border-ink/45" />
          <span className="block text-base">folha em branco</span>
        </p>
      )}
    </div>
  );
}

/** Three draws in a row: the light runs from one to the other until it gives up on somebody. */
function Lot({
  tied,
  accusedId,
  isLit,
  hasPopped,
  left,
  isOut,
  answerAt,
}: {
  tied: PlayerId[];
  accusedId: PlayerId;
  isLit: boolean;
  hasPopped: boolean;
  left: number;
  isOut: boolean;
  answerAt: number;
}) {
  const game = useRound();
  const { lives } = game.room.settings;
  const hop = useTimeline(answerAt - HOPS[0], HOPS.map((before) => HOPS[0] - before));
  // Counted from the end, so that the last hop lands on whoever it is.
  const ahead = (Math.max(0, tied.indexOf(accusedId)) + HOPS.length - hop + 1) % Math.max(1, tied.length);
  const onId = isLit ? accusedId : hop > 0 ? tied[ahead] : null;
  const perRow = tied.length > 6 ? Math.ceil(tied.length / 2) : tied.length;
  const isCrowd = tied.length > 3;

  return (
    <ul className="mx-auto flex w-full max-w-5xl flex-wrap items-end justify-center gap-y-3 px-2">
      {tied.map((id) => {
        const player = someone(game, id);
        const isOn = id === onId;
        const isIt = isLit && id === accusedId;
        const text = game.round.answers.find((entry) => entry.playerId === id)?.text ?? null;
        const before = game.round.lives?.find((entry) => entry.playerId === id)?.left ?? 0;
        return (
          <li key={id} className="relative flex flex-col items-center px-1" style={{ width: `min(${isCrowd ? 11 : 19}rem, ${100 / Math.max(2, perRow)}%)` }}>
            <span
              aria-hidden
              className={cn("absolute -inset-x-[18%] -top-[12%] bottom-0 transition-opacity duration-150", !isOn || isOut ? "opacity-0" : "opacity-100")}
              style={{ background: POOL }}
            />
            <div className={cn("relative flex w-full flex-col items-center transition-[opacity,transform] duration-200 ease-out", !isOn && "scale-94 opacity-45")}>
              <Bulbs
                left={isIt ? left : before}
                total={lives}
                popping={isIt && hasPopped}
                className={isCrowd ? "text-xl" : "text-[min(2.6rem,6dvh)] short:text-xl"}
              />
              <div
                data-player-id={id}
                className={cn("mt-1 w-[min(100%,34dvh)] transition-[filter] duration-500 short:w-[25dvh]", isIt && isOut && "brightness-55 saturate-60")}
              >
                {player ? <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} eager pose={isIt && hasPopped ? "flagra" : "base"} sizes="300px" /> : <Vacant />}
              </div>
              <p className="paper relative z-1 -mt-4 max-w-full px-3 pb-1.5 pt-1 text-center leading-tight short:-mt-6">
                <span className="block truncate text-base font-bold">{nameOf(game, id)}</span>
                {isCrowd ? null : <span className={cn("display block text-tomato-deep wrap-anywhere short:line-clamp-1 short:text-lg", (text?.length ?? 0) > 14 ? "line-clamp-2 text-lg" : "text-2xl")}>{text ?? "em branco"}</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
