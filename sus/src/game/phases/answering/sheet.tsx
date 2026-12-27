"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { api } from "../../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { useLastCall } from "@/director/clock";
import { useGameMutation, useRound } from "@/game/GameProvider";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { EASE_FALL, play, thump } from "../table/fx";
import { listNames } from "../table/text";

const TYPING_EVERY_MS = 2500;
/** Whoever is still typing when time runs out sends what is on the paper. */
const LAST_CALL_MS = 1500;

/**
 * Writing something and handing it in, whatever the paper looks like. `isFit`
 * says if a text may go out by itself when time runs out.
 */
export function useAnswerSheet<Field extends HTMLElement>(isFit: (text: string) => boolean = Boolean) {
  const { round, my } = useRound();
  const [send, sending] = useGameMutation(api.game.match.answer);
  const [setTyping] = useGameMutation(api.game.social.setTyping, { silent: true });
  const [draft, setDraft] = useState(my.answer ?? "");
  const [editing, setEditing] = useState(my.answer === null);
  // The ink only shows once the stamp has come down on it.
  const [stamped, setStamped] = useState(my.answer !== null);
  const sheet = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLImageElement>(null);
  const field = useRef<Field>(null);
  const typedAt = useRef(0);

  const text = draft.trim();
  // Where the phase comes back, a late answer must not go to the next question.
  const paper = round.quiz || round.prompt ? { text, seenAt: round.phaseStartedAt } : { text };

  // Say "not typing" on the way out, whatever the way.
  useEffect(
    () => () => {
      if (typedAt.current > 0) void setTyping({ typing: false });
    },
    [setTyping],
  );

  useLastCall(round.phaseEndsAt, LAST_CALL_MS, async () => {
    if (isFit(text) && my.answer === null && (await send(paper))) {
      setStamped(true);
      setEditing(false);
    }
  });

  async function deliver() {
    if (!text || sending) return;
    if (text === my.answer) return setEditing(false);
    if (!(await send(paper))) return;
    if (typedAt.current > 0) void setTyping({ typing: false });
    typedAt.current = 0;
    field.current?.blur();
    setStamped(false);
    setEditing(false);
    await play(
      stamp.current,
      [
        { transform: "translate3d(30%, -190%, 0) rotate(22deg)", opacity: 0 },
        { transform: "translate3d(6%, -120%, 0) rotate(10deg)", opacity: 1, offset: 0.55, easing: EASE_FALL },
        { transform: "translate3d(0, 0, 0) rotate(-6deg)", opacity: 1 },
      ],
      { duration: 420, easing: "ease-out" },
    );
    setStamped(true);
    playSfx("ready");
    buzz(20);
    thump(sheet.current, 0.02);
    void play(
      stamp.current,
      [
        { transform: "translate3d(0, 0, 0) rotate(-6deg)", opacity: 1 },
        { transform: "translate3d(0, 0, 0) rotate(-6deg)", opacity: 1, offset: 0.25 },
        { transform: "translate3d(40%, -170%, 0) rotate(18deg)", opacity: 0 },
      ],
      { duration: 520, easing: "ease-in" },
    );
  }

  function write(value: string) {
    const next = value.replace(/\n/g, " ");
    if (next.length > draft.length) playSfx("typing", { gain: 0.5 });
    setDraft(next);
    const now = Date.now();
    if (next && now - typedAt.current > TYPING_EVERY_MS) {
      typedAt.current = now;
      void setTyping({ typing: true });
    }
  }

  return { draft, text, write, editing, edit: () => setEditing(true), stamped, sending, deliver, sheet, stamp, field };
}

/** Comes down on the paper and leaves "Entregue" behind. */
export function Stamp({ ref, isDown, className, inkClassName }: { ref: Ref<HTMLImageElement>; isDown: boolean; className?: string; inkClassName?: string }) {
  return (
    <>
      {isDown ? (
        <span
          className={cn(
            "display pointer-events-none absolute bottom-4 right-5 -rotate-9 rounded-[0.35rem] border-4 border-velvet px-2.5 pb-1 pt-1.5 text-3xl text-velvet mix-blend-multiply sm:bottom-6 sm:right-9 sm:text-4xl",
            inkClassName,
          )}
        >
          Entregue
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- local prop */}
      <img
        ref={ref}
        src="/art/props/carimbo.webp"
        alt=""
        width={512}
        height={512}
        className={cn("pointer-events-none absolute bottom-6 right-4 w-36 opacity-0 sm:right-10 sm:w-44", className)}
      />
    </>
  );
}

/** Who the table is waiting for, by name: peer pressure works. */
export function Missing({ className }: { className?: string }) {
  const { round, me, nameOf } = useRound();
  const { eligibleIds, doneIds } = round.gate;
  const missing = eligibleIds.filter((id) => !doneIds.includes(id) && id !== me.id).map(nameOf);
  return (
    <p aria-live="polite" className={cn("text-lg font-medium leading-tight", className)}>
      {missing.length === 0 ? "Todo mundo entregou." : `${missing.length === 1 ? "Falta" : "Faltam"} ${listNames(missing)}.`}
    </p>
  );
}

/** How many handed it in already, with a hop for each. */
export function Delivered({ className }: { className?: string }) {
  const { eligibleIds, doneIds } = useRound().round.gate;
  return (
    <p className={cn("display display-shadow", className)}>
      <span
        key={doneIds.length}
        className="inline-block transition-transform duration-500 ease-pop starting:scale-150 motion-reduce:transition-none"
      >
        {doneIds.length}
      </span>{" "}
      de {eligibleIds.length} entregaram
    </p>
  );
}
