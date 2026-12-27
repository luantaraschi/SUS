"use client";

import { Check } from "lucide-react";
import * as m from "motion/react-m";
import { Fragment, useEffect, useRef } from "react";
import type { LifeLoss, LivesEntry, PlayerId, ResultView } from "../../../../convex/game/types";
import { playSfx, say, setMusic } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, Puppet, stage } from "@/stage";
import { useRound } from "../../GameProvider";
import { Bulbs } from "../../lives/Bulbs";
import { Actor } from "./Actor";
import { listNames, nameOf, someone } from "./people";
import { ReadyBar } from "./ReadyBar";
import { useBooth } from "./useBooth";
import { Slip } from "./WorstShow";

const FIRST_POP_MS = 900;
/** Leaves the end of the stage in view, so it is clear that it is still there. */
const PEEK_PX = 28;

type Loser = LifeLoss & { left: number; popAt: number };

/**
 * End of a round where lives are at stake: who lost a bulb and why, who is out
 * for good, and then the whole table with the light each one still has.
 */
export function LivesShow({ result, startedAt }: { result: ResultView; startedAt: number }) {
  const game = useRound();
  const { round } = game;
  const lives = round.lives ?? [];
  // The verdict has already burst one of them. The blanks go now, one by one.
  const isOld = (loss: LifeLoss) => loss.playerId === result.accusedId;
  const fresh = result.losses.filter((loss) => !isOld(loss));
  const every = Math.min(450, 2000 / Math.max(1, fresh.length));
  const losers: Loser[] = [...result.losses]
    .sort((one, other) => Number(isOld(other)) - Number(isOld(one)))
    .map((loss) => ({
      ...loss,
      left: lives.find((entry) => entry.playerId === loss.playerId)?.left ?? 0,
      popAt: isOld(loss) ? 0 : FIRST_POP_MS + fresh.indexOf(loss) * every,
    }));
  const fallen = losers.filter((loser) => loser.left === 0);

  const settledAt = Math.max(0, ...losers.map((loser) => loser.popAt)) + 700;
  const boardAt = settledAt + (fallen.length > 0 ? 2900 : 2300);
  const step = useTimeline(startedAt, [settledAt, boardAt]);
  const [isSettled, hasBoard] = [step > 0, step > 1];
  const wroteNothing = !round.answers.some((entry) => entry.text);

  useBeats(startedAt, [
    ...losers.map((loser) => ({
      at: loser.popAt,
      run: () => {
        if (isOld(loser)) return;
        playSfx("bulbPop");
        buzz(40);
        if (loser === losers.at(-1)) stage.shake();
      },
    })),
    {
      at: 200,
      // An empty box was already announced by the verdict.
      run: () => result.outcome === "spared" && wroteNothing && !result.hasFled && say("spared"),
    },
    {
      at: settledAt,
      run: () => {
        if (fallen.length > 0) {
          playSfx("ballotReveal");
          stage.shake();
          buzz([70, 40, 160]);
        }
        if (fresh.length > 0) say(fallen.some((loser) => !isOld(loser)) ? "eliminated" : "bulbOut");
      },
    },
  ]);

  const isGrim = losers.length > 0 && !hasBoard;
  useBooth(isGrim ? "loss" : "table", () => {
    setMusic("lobby");
    stage.camera("wide");
    stage.light(isGrim ? "suspense" : "warm");
  });

  // Phones show one thing at a time: slide down to the board, unless a finger
  // is already driving.
  const scroller = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const isDriven = useRef(false);
  useEffect(() => {
    if (!hasBoard || isDriven.current || window.innerWidth >= 1024 || !board.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollTo({ top: board.current.offsetTop - PEEK_PX, behavior: calm ? "auto" : "smooth" });
  }, [hasBoard]);
  const drive = () => {
    isDriven.current = true;
  };

  const only = losers.length === 1 ? losers[0] : null;
  const words = headlines({
    result,
    only,
    nameFor: (id) => (id === game.me.id ? "Você" : nameOf(game, id)),
    fallen: fallen.map((loser) => (loser.playerId === game.me.id ? "você" : nameOf(game, loser.playerId))),
    standing: lives.filter((entry) => entry.left > 0).length,
    wroteNothing,
  });

  return (
    <div className="flex h-full flex-col">
      <m.div
        ref={scroller}
        layoutScroll
        onPointerDown={drive}
        onWheel={drive}
        onKeyDown={drive}
        className={cn(
          "no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain",
          // What scrolls away goes into the dark, not under a hard edge.
          hasBoard && "max-lg:mask-[linear-gradient(transparent,#000_2.5rem)]",
        )}
      >
        <div className="mx-auto min-h-full max-w-2xl px-4 pb-6 lg:grid lg:max-w-7xl lg:grid-cols-[1fr_1.1fr] lg:gap-10 lg:pl-10 lg:pr-18">
          <div
            className={cn(
              "flex min-h-[calc(100dvh-13rem)] flex-col items-center justify-center-safe gap-4 py-2 transition-transform duration-900 ease-stage",
              "lg:sticky lg:top-0 lg:max-h-[calc(100dvh-13rem)] short:min-h-[calc(100dvh-11rem)] short:gap-2 short:py-0",
              !hasBoard && "lg:translate-x-[calc(55%+1rem)]",
            )}
          >
            <header className="text-center" aria-live="polite">
              <h2 className={cn("display display-shadow text-balance sm:text-6xl short:text-3xl", words.title.length > 12 ? "text-4xl lg:text-5xl" : "text-5xl")}>{words.title}</h2>
              <p className="mx-auto mt-1.5 max-w-md text-balance text-lg font-medium leading-snug text-sand sm:text-xl short:mt-0.5 short:text-base">{words.note.split("\n").map((sentence) => <Fragment key={sentence}><span className="inline-block">{sentence}</span> </Fragment>)}</p>
            </header>
            {losers.length === 0 ? (
              <span aria-hidden className="py-3 short:py-1">
                <Bulbs left={1} total={1} className="text-[min(13rem,28dvh)]" />
              </span>
            ) : only ? (
              <div className="flex flex-col items-center gap-3 sidebyside:flex-row sidebyside:gap-6 [@media(max-height:44rem)]:gap-0">
                <Fall loser={only} startedAt={startedAt} isSettled={isSettled} className="w-[min(60vw,40dvh-7.5rem)] [@media(max-height:44rem)_and_(max-width:36rem)]:w-[min(60vw,40dvh-5.2rem)] lg:w-[min(16rem,34dvh)] short:w-[32dvh]" />
                <Slip
                  text={round.answers.find((entry) => entry.playerId === only.playerId)?.text ?? null}
                  className="z-1 max-w-[min(88vw,26rem)] -rotate-1 sidebyside:max-w-[19rem] [@media(max-height:44rem)_and_(max-width:36rem)]:-mt-5"
                  themeClassName="[@media(max-height:44rem)_and_(max-width:36rem)]:hidden"
                />
              </div>
            ) : (
              <ul className="flex w-full max-w-xl flex-wrap items-end justify-center gap-x-2 gap-y-4 short:gap-y-2">
                {losers.map((loser) => (
                  <li
                    key={loser.playerId}
                    className={cn(
                      "flex flex-col items-center",
                      losers.length > 6
                        ? "w-[calc(25%-0.5rem)] [--puppet:min(100%,8.5dvh)] short:w-[calc(16.6%-0.5rem)]"
                        : losers.length > 3
                          ? "w-[calc(33%-0.5rem)] [--puppet:min(100%,13dvh)] short:w-[calc(16.6%-0.5rem)]"
                          : cn("[--puppet:min(100%,23dvh)] short:w-36", losers.length > 2 ? "w-[calc(33%-0.5rem)]" : "w-[calc(48%-0.5rem)] max-w-48"),
                      "short:[--puppet:17dvh]",
                    )}
                  >
                    <Fall loser={loser} startedAt={startedAt} isSettled={isSettled} isSmall={losers.length > 3} className="w-[var(--puppet)]" />
                    <p className="paper relative z-1 -mt-2 max-w-full px-2.5 short:-mt-4 pb-1.5 pt-1 text-center leading-tight">
                      <span className="block truncate text-base font-bold">{nameOf(game, loser.playerId)}</span>
                      <Reason loser={loser} />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <m.div
            ref={board}
            initial={false}
            animate={hasBoard ? { opacity: 1, y: 0 } : { opacity: 0, y: 60 }}
            // Side by side, the act first has to get out of the way.
            transition={{ type: "spring", stiffness: 170, damping: 25, delay: hasBoard ? 0.3 : 0 }}
            aria-hidden={!hasBoard}
            className="lg:self-center"
          >
            <LightBoard result={result} losers={losers} />
          </m.div>
        </div>
      </m.div>
      <ReadyBar isLastRound={result.isLastRound} shown={isSettled} />
    </div>
  );
}

/** A new line in the note is where it may break, if it has to. */
function headlines(input: {
  result: ResultView;
  only: Loser | null;
  nameFor: (id: PlayerId) => string;
  fallen: string[];
  standing: number;
  wroteNothing: boolean;
}): { title: string; note: string } {
  const { result, only, nameFor, fallen, standing, wroteNothing } = input;
  if (result.outcome === "void") return { title: "Rodada anulada", note: "Essa não valeu.\nNinguém perde vida." };
  const isAlone = standing === 1;
  if (result.losses.length === 0) {
    const note = isAlone
      ? "E no palco só sobrou uma luz."
      : result.isLastRound
        ? "Três rodadas sem ninguém perder vida.\nO show acaba aqui."
        : null;
    if (result.hasFled) return { title: "Fugiu da raia!", note: note ?? "Quem ia perder a vida saiu da mesa.\nNinguém mais paga por isso." };
    if (wroteNothing) return { title: "Deu branco geral!", note: note ?? "Ninguém escreveu, ninguém perde vida." };
    return { title: "Ninguém apagou!", note: note ?? "Sem votos, sem pior.\nTodo mundo segue como estava." };
  }
  if (only) {
    const why = { vote: "Deu o pior da rodada", lot: "Empatou até o fim, e a sorte escolheu", blank: "Deu branco na hora de escrever" }[only.reason];
    const name = nameFor(only.playerId);
    return only.left === 0
      ? { title: `${name} foi pro júri!`, note: `${why}.\n${isAlone ? "No palco só sobrou uma luz." : "Era a última lâmpada."}` }
      : { title: `${name} perdeu uma vida`, note: `${why}.\n${only.left === 1 ? "Só resta uma lâmpada" : `Ainda restam ${only.left}`}.` };
  }
  return {
    title: `${result.losses.length} vidas a menos`,
    note: isAlone
      ? "E no palco só sobrou uma luz."
      : fallen.length > 3
        ? `${fallen.length} foram pro júri de uma vez só.`
        : fallen.length > 0
          ? `${listNames(fallen).replace(/^você/, "Você")} ${fallen.length > 1 ? "foram" : "foi"} pro júri.`
          : "Ninguém saiu do palco ainda.",
  };
}

function Reason({ loser }: { loser: Loser }) {
  const { round } = useRound();
  const text = round.answers.find((entry) => entry.playerId === loser.playerId)?.text;
  if (loser.reason === "blank" || !text) return <span className="-mx-1 block whitespace-nowrap text-sm font-medium sm:text-base">{loser.reason === "lot" ? "no sorteio" : <><span className="max-[22.4rem]:sr-only">em </span>branco</>}</span>;
  return <span className="line-clamp-2 text-base font-semibold text-tomato-deep wrap-anywhere">{text}</span>;
}

/** One puppet and its bulbs. The last one takes the light of the puppet with it. */
function Fall({ loser, startedAt, isSettled, isSmall = false, className }: { loser: Loser; startedAt: number; isSettled: boolean; isSmall?: boolean; className?: string }) {
  const game = useRound();
  const isFresh = loser.popAt > 0;
  const hasPopped = useTimeline(startedAt, [loser.popAt]) > 0;
  const player = someone(game, loser.playerId);
  const isOut = loser.left === 0 && isSettled;
  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      <Bulbs
        left={loser.left + (hasPopped ? 0 : 1)}
        total={game.room.settings.lives}
        popping={isFresh && hasPopped}
        className={isSmall ? "text-base sm:text-xl" : "text-[min(2.8rem,5.4dvh)] short:text-2xl"}
      />
      {player ? (
        <div className="relative mt-1.5 w-full overflow-hidden">
          <Actor
            player={player}
            eager
            pose={hasPopped && !isOut ? "flagra" : "base"}
            sizes="320px"
            className={cn("transition-[filter] duration-700", isOut && "brightness-55 saturate-60")}
          />
        </div>
      ) : null}
      {isOut ? (
        <m.p
          initial={{ y: "-240%", rotate: -16, scale: 1.4 }}
          animate={{ y: 0, rotate: isSmall ? 0 : -6, scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 20 }}
          className={cn(
            "felt felt-velvet display absolute bottom-[6%] z-2 px-4 pb-1.5 pt-1 text-paper",
            isSmall ? "rounded-[0.6rem] px-2 text-lg after:hidden" : "text-4xl short:text-xl",
            // No room over there without hiding the face: it lands on the dead bulbs.
            "short:-top-1.5 short:bottom-auto short:px-3 short:py-0.5",
          )}
        >
          Júri
        </m.p>
      ) : null}
    </div>
  );
}

/** Everybody at the table: who still has light, how much, and who each one pointed at. */
function LightBoard({ result, losers }: { result: ResultView; losers: Loser[] }) {
  const { round } = useRound();
  const lives = round.lives ?? [];
  const lit = lives.filter((entry) => entry.left > 0).sort((one, other) => other.left - one.left);
  // Whoever has just fallen opens the bench.
  const jury = lives.filter((entry) => entry.left === 0).sort((one, other) => Number(other.lost !== null) - Number(one.lost !== null));
  const list = (entries: LivesEntry[]) => (
    <ol className={cn(lives.length > 6 && "sm:grid sm:grid-cols-2 sm:gap-x-5")}>
      {entries.map((entry) => (
        <Row key={entry.playerId} entry={entry} result={result} isOnStage={losers.some((loser) => loser.playerId === entry.playerId)} />
      ))}
    </ol>
  );
  return (
    <section aria-label="A mesa" className="board px-3.5 pb-2 pt-3 sm:px-5">
      <h3 className="display text-2xl text-tungsten">{lit.length === 0 ? "Ninguém de pé" : `${lit.length} de pé`}</h3>
      {list(lit)}
      {jury.length > 0 ? (
        <>
          <h3 className="display mt-3 text-2xl text-sand">{jury.length} no júri</h3>
          {list(jury)}
        </>
      ) : null}
    </section>
  );
}

function Row({ entry, result, isOnStage }: { entry: LivesEntry; result: ResultView; isOnStage: boolean }) {
  const game = useRound();
  const player = game.player(entry.playerId);
  if (!player) return null;
  const ballot = result.ballots.find((vote) => vote.voterId === player.id);
  const isJuror = entry.left === 0;
  return (
    <li className="flex min-w-0 items-center gap-2.5 border-b border-paper/10 py-1.5 last:border-0">
      <span
        // Whoever lost a life already stands on the stage above under this id.
        data-player-id={isOnStage ? undefined : player.id}
        className={cn("relative w-11 shrink-0 self-end overflow-hidden rounded-t-full sm:w-12", !player.isOnline && !player.isBot && "grayscale")}
      >
        <span className={cn("block", isJuror && "brightness-60")}>
          <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="48px" />
        </span>
        {game.round.gate.doneIds.includes(player.id) ? (
          <m.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 18 }}
            className="absolute bottom-0 right-0 grid size-5 place-items-center rounded-full bg-mint text-ink"
          >
            <Check className="size-3.5" strokeWidth={4} aria-label="já confirmou" />
          </m.span>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-lg font-bold leading-tight", player.id === game.me.id && "text-tungsten")}>{player.name}</p>
        {result.ballots.length > 0 ? (
          <p className="line-clamp-2 text-base leading-snug text-sand wrap-anywhere">
            {ballot ? (
              <>
                votou em <span className={cn("font-semibold text-paper", ballot.targetId === result.accusedId && "text-tungsten")}>{nameOf(game, ballot.targetId)}</span>
              </>
            ) : (
              "não votou"
            )}
          </p>
        ) : null}
      </div>
      {isJuror ? (
        entry.lost ? <span className="shrink-0 text-base font-semibold text-blush">caiu agora</span> : null
      ) : (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <Bulbs left={entry.left} total={game.room.settings.lives} className="text-xl" />
          {entry.lost ? <span className="text-sm font-semibold leading-none text-blush">perdeu uma</span> : null}
        </span>
      )}
    </li>
  );
}
