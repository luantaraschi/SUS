"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, type CSSProperties } from "react";
import { api } from "../../../convex/_generated/api";
import { COUNT } from "../../../convex/game/orders";
import type { Gesture, RoundView } from "../../../convex/game/types";
import { playSfx, say, setMusic } from "@/director/audio";
import { serverNow, useBeats, useClockEpoch, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Button } from "@/ui";
import { CastMember } from "../CastMember";
import { useGameMutation, useRound } from "../GameProvider";
import { KINDS, sayGesture } from "../orders/gestures";
import { GestureTag } from "../orders/GestureTag";
import { KindArt } from "../orders/KindArt";
import css from "../orders/count.module.css";
import { useBooth } from "./finale/useBooth";
import { CallVote } from "./table/CallVote";

type Orders = NonNullable<RoundView["orders"]>;

/** How long "já!" owns the screen before it asks the table to hold still. */
const SHOUT_MS = 900;
/** "E a ordem era..." ends as the order comes in. */
const DRUM_AT = COUNT.reveal - 1500;
/** Past this, whoever arrives gets the order without the fanfare. */
const FRESH_MS = 2500;
const MARKS = [COUNT.three, COUNT.two, COUNT.one, COUNT.go, COUNT.go + SHOUT_MS, DRUM_AT];

const BEATS = [
  { digit: "3", word: "Três", ink: "text-mint" },
  { digit: "2", word: "Dois", ink: "text-tungsten" },
  { digit: "1", word: "Um", ink: "text-tomato" },
  { digit: "Já!", word: null, ink: "text-paper" },
] as const;

/**
 * Three, two, one, now: the same frame on every phone at the same instant,
 * whatever the role. The order is not here until the server sends it, so there
 * is nothing on this page for a curious SUS to find.
 */
export function Count() {
  const { round } = useRound();
  const { orders, phaseStartedAt } = round;
  const step = useTimeline(phaseStartedAt, MARKS);
  const isTold = orders !== null && orders.told.length >= orders.index;
  const scene = isTold ? "told" : step >= 5 ? "hold" : step === 0 ? "ready" : `beat${step}`;

  useBooth(scene, () => {
    setMusic(scene === "told" ? "debate" : null);
    stage.light(scene === "beat4" ? "party" : scene === "hold" || scene === "told" ? "warm" : "suspense");
    stage.camera(scene === "beat3" ? "tight" : scene === "beat1" || scene === "beat2" || scene === "ready" ? "close" : "wide");
  });

  const beat = (line: "three" | "two" | "one") => () => {
    playSfx("tickUrgent");
    say(line);
    buzz(45);
  };
  useBeats(phaseStartedAt, [
    { at: COUNT.three, run: beat("three") },
    { at: COUNT.two, run: beat("two") },
    { at: COUNT.one, run: beat("one") },
    {
      at: COUNT.go,
      run: () => {
        say("now");
        playSfx("spotlight");
        stage.shake();
        // One cannon on each side, clear of the word.
        for (const side of [0.06, 0.94]) stage.burst("confetti", { x: window.innerWidth * side, y: window.innerHeight * 0.8, amount: 45 });
        buzz(260);
      },
    },
    { at: DRUM_AT, run: () => say("told") },
  ]);

  const landed = useRef(false);
  useEffect(() => {
    if (!isTold || landed.current) return;
    landed.current = true;
    if (serverNow() - phaseStartedAt > COUNT.reveal + FRESH_MS) return;
    playSfx("ballotReveal");
    playSfx("laugh", { delay: 0.7 });
    buzz([30, 40, 60]);
  }, [isTold, phaseStartedAt]);

  if (!orders) return null;
  const { call } = KINDS[orders.kind];
  const beatNow = step >= 1 && step <= 4 && !isTold ? BEATS[step - 1] : null;

  return (
    <div className="relative h-full overflow-hidden">
      <AnimatePresence initial={false}>
        {scene === "ready" ? (
          <m.div
            key="ready"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.16 } }}
            className="absolute inset-0 grid place-content-center justify-items-center gap-3 px-4 text-center short:gap-1"
          >
            <KindArt kind={orders.kind} className={css.prop} />
            <p className="display display-shadow text-balance text-6xl leading-none sm:text-8xl short:text-6xl">{call}</p>
            <p className="text-2xl font-semibold text-sand sm:text-3xl short:text-xl">Mãos livres, olhos na mesa!</p>
          </m.div>
        ) : beatNow ? (
          <m.div
            key={beatNow.digit}
            aria-hidden
            initial={{ opacity: 0, scale: 2.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.13 } }}
            transition={{ type: "spring", stiffness: 560, damping: 25, opacity: { duration: 0.07 } }}
            className="absolute inset-0 grid place-content-center justify-items-center"
          >
            <span className={css.ring} />
            <span className={cn("display display-shadow relative", beatNow.word ? css.digit : css.shout, beatNow.ink)}>{beatNow.digit}</span>
            {beatNow.word ? <span className={cn("display display-shadow relative", css.word)}>{beatNow.word}</span> : null}
          </m.div>
        ) : (
          <m.div key="after" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0">
            <After orders={orders} isTold={isTold} isDrumming={step >= 6} />
          </m.div>
        )}
      </AnimatePresence>
      {step === 4 && !isTold ? <span aria-hidden className={css.flash} /> : null}
      {/* The count for whoever cannot see it. Each word replaces the last. */}
      <p aria-live="assertive" className="sr-only">
        {isTold ? orders.told[orders.index - 1].text : beatNow ? (beatNow.word ?? "Já! Agora!") : scene === "ready" ? `${call}. Prepare-se.` : "Segura e olha em volta."}
      </p>
    </div>
  );
}

/** Everybody holds still, and then the order falls on the table. */
function After({ orders, isTold, isDrumming }: { orders: Orders; isTold: boolean; isDrumming: boolean }) {
  const { round } = useRound();
  const now = orders.gestures.filter((gesture) => gesture.lap === orders.index);
  const text = isTold ? orders.told[orders.index - 1].text : "";
  const { phaseStartedAt: startedAt } = round;

  return (
    <div className={css.after} data-crowd={now.length > 0 || undefined}>
      <div className={css.centre}>
        <AnimatePresence initial={false} mode="popLayout">
          {isTold ? (
            <m.div
              key="order"
              initial={{ opacity: 0, y: "-40dvh", rotate: -7 }}
              animate={{ opacity: 1, y: 0, rotate: -0.8 }}
              transition={{ type: "spring", stiffness: 300, damping: 21 }}
              className={cn("paper", css.order)}
            >
              <KindArt kind={orders.kind} className={css.pinned} />
              <p className="text-lg font-semibold leading-none text-ink/75 sm:text-2xl">A ordem era</p>
              <p className={cn("display text-balance text-tomato-deep wrap-anywhere", css.sentence)} style={{ "--letters": text.length } as CSSProperties}>
                {text}
              </p>
            </m.div>
          ) : (
            <m.div key="hold" exit={{ opacity: 0, transition: { duration: 0.1 } }} className="grid justify-items-center gap-2 text-center short:gap-0">
              <KindArt kind={orders.kind} className={css.held} />
              <p className={cn("display display-shadow text-tungsten", css.hold)}>Segura!</p>
              <p className={cn("display display-shadow", css.look)}>{isDrumming ? "E a ordem era..." : "Olha em volta!"}</p>
            </m.div>
          )}
        </AnimatePresence>
      </div>
      {now.length > 0 ? <Crowd gestures={now} /> : null}
      <div className={css.foot}>
        <Fuse key={isTold ? "told" : "hold"} from={startedAt + (isTold ? COUNT.reveal : COUNT.go)} to={isTold ? (round.phaseEndsAt ?? startedAt + COUNT.end) : startedAt + COUNT.reveal} />
        {isTold ? <Next isLast={orders.index === orders.total} /> : null}
      </div>
    </div>
  );
}

/** What is left of this moment, as a line that burns down. */
function Fuse({ from, to }: { from: number; to: number }) {
  // Setting the clock moves the flame too.
  const clock = useClockEpoch();
  const line = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!line.current) return;
    line.current.style.animationDelay = `${from - serverNow()}ms`;
    line.current.style.animationDuration = `${to - from}ms`;
  }, [from, to, clock]);
  return (
    <span aria-hidden className="mx-auto block h-2.5 w-full max-w-xl overflow-hidden rounded-full bg-ink/70 motion-reduce:invisible">
      <span ref={line} className={css.fuse} />
    </span>
  );
}

/** The puppets that play did something too. People did theirs in the room. */
function Crowd({ gestures }: { gestures: Gesture[] }) {
  const { player, nameOf } = useRound();
  const count = gestures.length;
  const rows = count <= 4 ? 1 : count <= 8 ? 2 : 3;
  const wideRows = count <= 7 ? 1 : 2;
  return (
    <ul className={css.crowd} style={{ "--rows": rows, "--cols": Math.ceil(count / rows), "--wide-rows": wideRows, "--wide-cols": Math.ceil(count / wideRows) } as CSSProperties}>
      {gestures.map((gesture) => {
        const person = player(gesture.playerId);
        if (!person) return null;
        return (
          <m.li key={gesture.playerId} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 20 }} className={css.seat}>
            <GestureTag gesture={gesture} />
            <CastMember player={person} pose="flagra" eager sizes="150px" />
            <span className="sr-only">{sayGesture(gesture, nameOf)}</span>
          </m.li>
        );
      })}
    </ul>
  );
}

/** Enough people ready and the show moves on, or straight to the ballot. */
function Next({ isLast }: { isLast: boolean }) {
  const { round, my, me } = useRound();
  const [ready, sending] = useGameMutation(api.game.match.ready);
  const isAsked = round.gate.kind === "ready" && round.gate.eligibleIds.includes(me.id);
  return (
    <div className="mx-auto flex min-h-16 w-full max-w-xl items-stretch gap-3">
      {isAsked && !my.isReady ? (
        <Button
          silent
          pending={sending}
          className="min-w-0 flex-1 px-3 text-2xl leading-none"
          onClick={() => {
            playSfx("ready");
            buzz(20);
            void ready({ seenAt: round.phaseStartedAt });
          }}
        >
          {isLast ? "Bora debater" : "Próximo gesto"}
        </Button>
      ) : (
        <p role="status" className="flex min-w-0 flex-1 items-center justify-center text-center text-lg font-medium leading-tight text-balance">
          {isAsked ? "Esperando mais gente..." : isLast ? "Já vem o debate." : "Já vem o próximo gesto."}
        </p>
      )}
      <div className="min-w-0 flex-1">
        <CallVote quiet />
      </div>
    </div>
  );
}
