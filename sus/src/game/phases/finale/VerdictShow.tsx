"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { CityBallot, MyRoundView, PlayerId, PublicPlayer, VerdictView } from "../../../../convex/game/types";
import { duck, playSfx, say, setMusic } from "@/director/audio";
import { serverNow, useBeats, useClockEpoch, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Ledge } from "../../CastRow";
import { useRound } from "../../GameProvider";
import { modeInfo } from "../../modes";
import { Actor, Strings, SusGlow } from "./Actor";
import { fitClass, nameOf, plural, someone } from "./people";
import { useBooth } from "./useBooth";

/** The breaker in lightsOut.mp3 falls 450 ms in; the roll closes 2420 ms in. */
const BREAKER_MS = 450;
const ROLL_MS = 2420;
/** The rope in revealSus.mp3 snaps 620 ms in: the light comes back on the snap. */
const SNAP_MS = 620;
/** Long enough for the answer to arrive from the server while it is dark. */
const DARK_MS = 1000;
const COMMENT_MS = 2300;
const STALE_MS = 1500;

export type Act = "urn" | "count" | "hush" | "dimming" | "dark" | "answer" | "comment";

export function VerdictShow({ verdict, startedAt }: { verdict: VerdictView; startedAt: number }) {
  const game = useRound();
  const { ballots, accusedId, accusedIsImpostor, timeline } = verdict;
  const { firstBallotAt, ballotEvery, suspenseAt, revealAt } = timeline;
  const total = ballots.length;

  const step = useTimeline(startedAt, [
    ...ballots.map((_, index) => firstBallotAt + index * ballotEvery),
    suspenseAt,
    revealAt - BREAKER_MS,
    revealAt,
    revealAt + DARK_MS,
    revealAt + COMMENT_MS,
  ]);
  const read = Math.min(step, total);
  const after = step - total;
  const due: Act =
    after > 0 ? (["hush", "dimming", "dark", "answer", "comment"] as const)[after - 1] : read > 0 ? "count" : "urn";
  // The clock may get to the answer before the answer gets to the phone.
  const isKnown = verdict.isRevealed !== false;
  const act: Act = due === "answer" || due === "comment" ? (isKnown ? due : "dark") : due;
  const isLit = act === "answer" || act === "comment";
  const isCaught = accusedId !== null && accusedIsImpostor;

  useBeats(startedAt, [
    { at: firstBallotAt - 700, run: () => playSfx("ballotDrop") },
    ...ballots.map((_, index) => ({
      at: firstBallotAt + index * ballotEvery,
      run: () => {
        const weight = total > 1 ? index / (total - 1) : 1;
        playSfx("ballotReveal", { gain: 0.55 + weight * 0.75, rate: 1.06 - weight * 0.14 });
        buzz(12 + Math.round(weight * 34));
        if (index === total - 1 && total > 1) stage.shake();
      },
    })),
    {
      at: suspenseAt,
      run: () => {
        duck(revealAt - suspenseAt + DARK_MS);
        if (accusedId) say("itWas");
      },
    },
    { at: revealAt - ROLL_MS, run: () => playSfx("drumroll") },
    { at: revealAt - BREAKER_MS, run: () => playSfx("lightsOut") },
  ]);

  // The answer only leaves the server at `revealAt`, so these wait for it
  // instead of running on the clock: said early, it would be a guess.
  const answerAt = startedAt + revealAt + DARK_MS;
  const clock = useClockEpoch();
  useEffect(() => {
    const wait = answerAt - SNAP_MS - serverNow();
    if (!isKnown || !isCaught || wait < -SNAP_MS) return;
    const timer = setTimeout(() => playSfx("revealSus"), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [isKnown, isCaught, answerAt, clock]);

  const answer = useRef(() => {});
  useEffect(() => {
    answer.current = () => {
      if (!isCaught) {
        playSfx("revealInnocent");
        buzz(40);
        return;
      }
      stage.shake();
      buzz([90, 50, 220]);
      stage.burst("fluff", {
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.62,
        amount: 46,
        colors: ["#c6f432", "#8fb512", "#fff0d6"],
      });
    };
  });
  const line = isCaught ? "caught" : accusedId ? "innocent" : total > 0 ? "escaped" : "silent";
  useEffect(() => {
    // Somebody who reloads afterwards sees the answer, without the fanfare.
    if (!isLit || serverNow() - answerAt > STALE_MS) return;
    const timers = [
      setTimeout(() => answer.current(), 0),
      setTimeout(() => say(line), 420),
      setTimeout(() => playSfx(isCaught ? "gasp" : "laugh"), 900),
    ];
    return () => timers.forEach(clearTimeout);
  }, [isLit, isCaught, line, answerAt]);

  useBooth(act, () => {
    if (act === "urn" || act === "count") return;
    setMusic(null);
    if (act === "hush" || act === "dimming") stage.camera("tight");
    else if (act === "dark") stage.light("out");
    else {
      stage.light(isCaught ? "sus" : "warm");
      stage.camera(isCaught ? "tight" : "wide");
    }
  });

  // Both are needed on the exact frame the light returns.
  useEffect(() => {
    new Image().src = "/art/props/cruzeta.webp";
  }, []);

  const accused = someone(game, accusedId);
  const isMine = accusedId === game.me.id;
  const { settings, susIsUnaware = false } = modeInfo(game.room.modeId);
  // News to the accused as well: their card was the odd one all along.
  const mySecret = isLit && isCaught && isMine && susIsUnaware ? game.my.secret : null;
  const words = answerWords({
    name: accusedId ? (isMine ? "Você" : nameOf(game, accusedId)) : null,
    isCaught,
    total,
    many: game.round.impostorCount > 1,
    lastChance: settings.includes("lastChance") && game.room.settings.lastChance,
    isUnaware: susIsUnaware,
  });
  const closing = act !== "urn" && act !== "count";

  return (
    <div className="relative h-full overflow-hidden">
      <Count ballots={ballots} read={read} act={act} accusedId={accusedId} />

      {closing ? (
        <div className="absolute inset-0 flex flex-col justify-end">
          {accusedId ? (
            <div className="relative mx-auto aspect-square w-[min(100vw,54dvh)] short:w-[46dvh] shrink-0 translate-y-[2%]">
              {isLit && isCaught ? <Strings /> : null}
              <m.div
                className="origin-bottom"
                initial={false}
                animate={
                  isLit && !isCaught ? { scaleY: 0.85, rotate: -7, y: "4%" } : { scaleY: 1, rotate: 0, y: 0 }
                }
                transition={{ type: "spring", stiffness: 60, damping: 13, delay: isLit ? 0.5 : 0 }}
              >
                {accused ? (
                  <Actor
                    player={accused}
                    eager
                    idle={!isCaught || !isLit}
                    pose={isCaught && (isLit || act === "dark") ? "flagra" : "base"}
                    sizes="600px"
                  />
                ) : (
                  <Vacant />
                )}
              </m.div>
              <SusGlow on={isLit && isCaught} className="-inset-x-[50vw] -top-1/4" />
              {mySecret ? <OddCard secret={mySecret} /> : null}
            </div>
          ) : null}
          <Counter>
            <p className={cn("display display-shadow short:text-4xl", fitClass(words.lead.length))}>{words.lead}</p>
            <div className="grid h-[clamp(4.4rem,13dvh,8rem)] place-items-center short:h-12">
              {isLit ? (
                <m.p
                  initial={isCaught ? { scale: 2.4, rotate: -9 } : { y: "35%", opacity: 0 }}
                  animate={isCaught ? { scale: 1, rotate: -2 } : { y: 0, opacity: 1 }}
                  transition={
                    isCaught
                      ? { type: "spring", stiffness: 480, damping: 19 }
                      : { type: "spring", stiffness: 90, damping: 18 }
                  }
                  className={cn(
                    "display display-shadow whitespace-nowrap",
                    isCaught ? "text-[min(24vw,13dvh,8.5rem)] text-sus" : "text-[min(17vw,11dvh,7rem)] text-tungsten",
                  )}
                >
                  {words.answer}
                </m.p>
              ) : (
                <Ellipsis />
              )}
            </div>
            <p
              aria-hidden={act !== "comment"}
              className={cn(
                "min-h-7 text-lg font-medium text-sand transition-opacity duration-500 sm:text-xl",
                act === "comment" ? "opacity-100" : "opacity-0",
              )}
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
          act === "dimming" && "opacity-80 transition-opacity duration-450 ease-[steps(4,end)]",
        )}
      />
      <p aria-live="assertive" className="sr-only">
        {isLit ? `${words.lead} ${words.answer} ${words.comment}${mySecret ? ` A sua era outra: ${mySecret.text}` : ""}` : ""}
      </p>
    </div>
  );
}

function answerWords(input: {
  name: string | null;
  isCaught: boolean;
  total: number;
  many: boolean;
  lastChance: boolean;
  isUnaware: boolean;
}) {
  const { name, isCaught, total, many, lastChance, isUnaware } = input;
  if (!name) {
    return total > 0
      ? { lead: "A mesa deu", answer: "empate.", comment: "Ninguém sai, e o SUS sai no lucro." }
      : { lead: "A urna veio", answer: "vazia.", comment: "Ninguém votou. O SUS agradece a gentileza." };
  }
  const lead = `${name} era`;
  if (!isCaught) return { lead, answer: "inocente.", comment: "Mesa errada. O SUS está adorando." };
  return {
    lead,
    answer: many ? "um SUS!" : "o SUS!",
    comment: isUnaware
      ? lastChance
        ? "E nem sabia! Ainda resta uma chance."
        : "E nem sabia. Que cara de inocente."
      : lastChance
        ? "Calma. Ainda resta uma última chance."
        : "Os pauzinhos apareceram.",
  };
}

/**
 * Pinned on the accused, on their own phone only: the card they trusted the
 * whole round. It never says what the table got, which they may still guess.
 */
function OddCard({ secret }: { secret: NonNullable<MyRoundView["secret"]> }) {
  const isQuestion = secret.kind === "question";
  return (
    <m.div
      initial={{ y: "-40%", rotate: 12, scale: 1.5, opacity: 0 }}
      animate={{ y: 0, rotate: -3, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 21, delay: 0.75 }}
      className="paper absolute inset-x-0 bottom-[7%] mx-auto w-fit max-w-[min(84%,24rem)] px-5 pb-3 pt-2 text-center short:inset-x-auto short:bottom-[12%] short:left-full short:ml-3 short:w-max short:max-w-[30vw]"
    >
      <p className="text-base font-semibold leading-tight">A sua era outra:</p>
      <p
        className={cn(
          "text-balance break-words",
          isQuestion ? "mt-1 text-base font-bold leading-snug sm:text-lg" : "display text-tomato-deep",
          !isQuestion && (secret.text.length > 14 ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl short:text-3xl"),
        )}
      >
        {secret.text}
      </p>
    </m.div>
  );
}

/** The painted front of the little theatre. What is said here is the caption. */
export function Counter({ children }: { children: React.ReactNode }) {
  return (
    <m.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 170, damping: 26 }}
      className="relative z-1"
    >
      <Ledge />
      <div className="-mt-px bg-ink bg-[radial-gradient(70%_120%_at_50%_0%,rgb(107_17_27/0.55),transparent_80%)] px-4 pb-[max(1.4rem,env(safe-area-inset-bottom))] pt-3 text-center sm:pb-8 short:pb-2 short:pt-1">
        {children}
      </div>
    </m.div>
  );
}

export function Ellipsis() {
  return (
    <span aria-hidden className="flex gap-[0.28em] text-6xl">
      {[0, 1, 2].map((dot) => (
        <m.span
          key={dot}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 15, delay: 0.5 + dot * 0.55 }}
          className="size-[0.26em] rounded-full bg-paper"
        />
      ))}
    </span>
  );
}

/** The accused left the room before hearing it. The light stays on the mic. */
export function Vacant() {
  return (
    <div className="grid aspect-square w-full place-items-end justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img src="/art/props/microfone.webp" alt="" width={512} height={512} className="w-3/5 rotate-12" />
    </div>
  );
}

/** `id` is null for the votes that send nobody away, in the city. */
type Column = { id: PlayerId | null; player: PublicPlayer | undefined; name: string; voters: string[] };

/** Ballots leave the box one by one and pile up under whoever they name. */
export function Count({
  ballots,
  read,
  act,
  accusedId,
  taken,
}: {
  ballots: CityBallot[];
  read: number;
  act: Act;
  accusedId: PlayerId | null;
  /** Puppets the scene that comes next already has in hand. Given, a tie does not stay up here. */
  taken?: readonly PlayerId[];
}) {
  const game = useRound();
  const closing = act !== "urn" && act !== "count";
  const isEmpty = ballots.length === 0;
  const leaders = useMemo(() => leadersOf(ballots), [ballots]);

  const columns: Column[] = [];
  for (const { voterId, targetId } of ballots.slice(0, read)) {
    let column = columns.find((entry) => entry.id === targetId);
    if (!column) {
      column = { id: targetId, player: someone(game, targetId), name: targetId ? nameOf(game, targetId) : "Ninguém", voters: [] };
      columns.push(column);
    }
    column.voters.push(nameOf(game, voterId));
  }
  const perRow = columns.length > 6 ? Math.ceil(columns.length / 2) : Math.max(3, columns.length);
  const current = ballots[read - 1];
  const currentName = !current ? "" : current.targetId ? nameOf(game, current.targetId) : "ninguém sair";
  const weight = ballots.length > 1 ? (read - 1) / (ballots.length - 1) : 1;
  // A tie keeps the leaders standing, side by side, on equal piles.
  const isTie = closing && !accusedId && !isEmpty && !taken;
  const standing = isTie ? columns.filter((column) => leaders.includes(column.id)) : columns;

  return (
    <div className="absolute inset-0 flex flex-col">
      <m.div
        initial={false}
        animate={
          closing && !isEmpty
            ? { y: "-60%", opacity: 0 }
            : read > 0
              ? { y: 0, opacity: 1 }
              : { y: isEmpty ? "5dvh" : "18dvh", opacity: 1 }
        }
        transition={{ type: "spring", stiffness: 200, damping: 26 }}
        className="relative mx-auto flex w-full flex-col items-center pt-[max(1rem,env(safe-area-inset-top))]"
      >
        <div className="relative z-1 h-[clamp(5.6rem,16dvh,9rem)] w-full short:h-20">
          {current ? (
            <m.div
              key={read}
              initial={{ y: "95%", scale: 0.35, rotateX: 88 }}
              animate={{ y: 0, scale: 1 + weight * 0.12, rotateX: 0, rotate: read % 2 ? -2.2 : 1.8 }}
              transition={{ type: "spring", stiffness: 430, damping: 25 }}
              style={{ transformPerspective: 700 }}
              className="paper absolute inset-x-0 bottom-0 mx-auto w-[min(21rem,80vw)] px-4 pb-3 pt-2.5 text-center"
            >
              <p className="truncate text-lg font-semibold leading-tight">{nameOf(game, current.voterId)} {current.targetId ? "votou em" : "votou para"}</p>
              <p
                className={cn(
                  "display truncate pb-0.5 text-tomato-deep",
                  currentName.length > 11 ? "text-4xl" : "text-5xl",
                )}
              >
                {currentName}
              </p>
            </m.div>
          ) : null}
        </div>
        <m.div
          initial={false}
          animate={
            read > 0
              ? { scale: 1, rotate: read % 2 ? 1.6 : -1.6 }
              : isEmpty && closing
                ? { scale: 1.7, rotate: act === "hush" ? [0, -14, 12, -16, 14, -10, 0] : 0 }
                : { scale: [1.55, 1.7, 1.62], rotate: [0, -5, 4, -3, 0] }
          }
          transition={
            read > 0
              ? { type: "spring", stiffness: 600, damping: 12 }
              : isEmpty && closing
                ? { duration: 1.5, ease: "easeInOut" }
                : { duration: 0.9, delay: 0.4, ease: "easeInOut" }
          }
          className="-mt-3 w-[clamp(6.5rem,20dvh,13rem)] short:hidden"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
          <img src="/art/props/urna.webp" alt="" width={512} height={512} className="block w-full" />
        </m.div>
      </m.div>

      {/* Tied piles climb exactly as high as the counter that slides in below. */}
      <div
        className={cn(
          "mt-auto transition-transform duration-600 ease-stage motion-reduce:transition-none",
          isTie &&
            "-translate-y-[calc(clamp(4.4rem,13dvh,8rem)+7.4rem)] sm:-translate-y-[calc(clamp(4.4rem,13dvh,8rem)+9.4rem)] short:-translate-y-[8.2rem]",
        )}
      >
        <m.ul
          aria-label="Votos lidos"
          initial={false}
          animate={closing && !isTie ? { y: "60%", opacity: 0 } : { y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 170, damping: 26 }}
          style={{ "--per-row": perRow } as CSSProperties}
          className="mx-auto flex w-full max-w-5xl flex-wrap items-end justify-center gap-y-2 px-2"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {standing.map((column, index) => (
              <m.li
                key={column.id ?? "nobody"}
                layout="position"
                initial={{ y: "60%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: "110%", opacity: 0, transition: { duration: 0.3 } }}
                transition={{ type: "spring", stiffness: 260, damping: 25 }}
                aria-label={`${column.name}: ${plural(column.voters.length, "voto", "votos")}, de ${column.voters.join(", ")}`}
                className="flex w-[min(7rem,100%/var(--per-row))] flex-col items-center px-1 sm:w-[min(9.5rem,100%/var(--per-row))] lg:w-[min(11rem,100%/var(--per-row))] 2xl:w-[min(14rem,100%/var(--per-row))] short:w-[min(6rem,100%/var(--per-row))]"
              >
                <Pile column={column} middle={(standing.length - 1) / 2 - index} hideActor={closing && (column.id === accusedId || (column.id !== null && (taken?.includes(column.id) ?? false)))} />
              </m.li>
            ))}
          </AnimatePresence>
        </m.ul>
      </div>
      <m.div initial={false} animate={{ y: closing ? "100%" : 0 }} transition={{ duration: 0.25 }}>
        <Ledge />
      </m.div>
    </div>
  );
}

const SLIP_REM = 1.65;
const FULL_PILE = 7;

function Pile({ column, middle, hideActor }: { column: Column; middle: number; hideActor: boolean }) {
  const { player, name, voters } = column;
  const overlap = voters.length > FULL_PILE ? (FULL_PILE / voters.length - 1) * SLIP_REM : 0;
  return (
    <>
      <div className="w-[min(100%,6.2rem)] sm:w-full">
        {hideActor ? null : player ? <Actor player={player} sizes="176px" /> : column.id === null ? <EmptyHouse /> : <Vacant />}
      </div>
      <m.p
        layout="position"
        className="relative z-1 -mt-2 max-w-full truncate rounded-[0.25rem] bg-tungsten px-2 py-0.5 text-base font-bold leading-tight text-ink shadow-[0_0.12rem_0_var(--color-tungsten-deep)]"
      >
        {name}
      </m.p>
      <div aria-hidden className="flex w-full flex-col-reverse pt-0.5">
        {voters.map((voter, index) => (
          <m.span
            key={index}
            initial={{ x: middle * 70, y: -190, scale: 1.7, rotate: middle * 8 + 10 }}
            animate={{ x: 0, y: 0, scale: 1, rotate: ((index * 37) % 5) - 2 }}
            transition={{ type: "spring", stiffness: 320, damping: 24, delay: 0.16 }}
            style={{ height: `${SLIP_REM}rem`, marginBottom: index > 0 ? `${overlap}rem` : undefined }}
            className="paper block w-full truncate px-1.5 text-center text-sm font-semibold leading-[1.6rem] shadow-[0_0.1rem_0_var(--color-paper-deep),0_0.2rem_0.4rem_rgb(10_4_6/0.4)]"
          >
            {voter}
          </m.span>
        ))}
      </div>
    </>
  );
}

/** What stands over the votes for "nobody leaves". */
function EmptyHouse() {
  return (
    <div className="relative aspect-square w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img src="/art/city/casa-2.webp" alt="" width={340} height={409} className="absolute bottom-0 left-1/2 h-[92%] w-auto -translate-x-1/2" />
    </div>
  );
}

export function leadersOf<Id extends PlayerId | null>(ballots: readonly { targetId: Id }[]): Id[] {
  const counts = new Map<Id, number>();
  for (const { targetId } of ballots) counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  return [...counts].filter(([, count]) => count === top).map(([id]) => id);
}
