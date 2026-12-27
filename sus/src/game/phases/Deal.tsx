"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import type { PlayerId } from "../../../convex/game/types";
import { Button } from "@/ui";
import { cn } from "@/lib/cn";
import { useGameMutation, useRound } from "../GameProvider";
import { ScaleSign } from "../scale/ScaleSign";
import { Envelope } from "./opening/Envelope";
import { Limelight } from "./opening/Limelight";
import { joinNames } from "./opening/names";
import styles from "./opening/opening.module.css";
import { sayCard, secretCopy, type SecretCopy } from "./opening/secret";
import { SecretCard } from "./opening/SecretCard";
import { useHold } from "./opening/useHold";

/**
 * The most private moment of the match. Everything outside the card is the
 * same for every role: height, words, sound, timing.
 */
export function Deal() {
  const { my, me, room, round, nameOf } = useRound();
  const copy = secretCopy(my, room.modeId, (id) => nameOf(id as PlayerId), round.scale, me.id);
  return copy ? <MyEnvelope copy={copy} /> : <Audience />;
}

/** `sign` hangs over the envelope and `aside` stands at the foot, for phases with something to add. */
export function MyEnvelope({ copy, action = "Já decorei", sign, aside }: { copy: SecretCopy; action?: string; sign?: ReactNode; aside?: ReactNode }) {
  const { round, my, me } = useRound();
  const [ready, sending] = useGameMutation(api.game.match.ready);
  const { open, latched, peeked, taps, toggle, bind } = useHold();
  const waits = round.gate.eligibleIds.includes(me.id);

  return (
    // Lying almost flat, the envelope takes the whole height and the rest stands beside it.
    <div className="relative mx-auto flex h-full max-w-3xl flex-col items-center px-4 pb-1 sm:pb-4 flat:grid flat:grid-cols-[minmax(0,1fr)_17rem] flat:grid-rows-[1fr_auto_auto_1fr] flat:gap-x-4 flat:pb-1">
      <Limelight />
      <div className="contents flat:col-start-2 flat:row-start-1 flat:block flat:self-end">{sign}</div>
      {/* On small screens the card carries it alone. */}
      {round.scale ? <ScaleSign scale={round.scale} slim className="mt-1 hidden max-w-xl shrink-0 [@media(min-height:44rem)]:block" /> : null}
      <div className={cn("relative w-full min-h-0 flex-1 flat:col-start-1 flat:row-span-4 flat:row-start-1 flat:h-full", styles.scene)}>
        <button
          type="button"
          {...bind}
          aria-label="Seu envelope. Segure para ler, solte para fechar."
          className={cn(styles.hold, "group mx-auto flex h-full cursor-pointer items-center justify-center rounded-felt outline-offset-[-4px]")}
        >
          <span className={cn("block transition-transform duration-200 ease-out", open && "scale-[1.015]")}>
            <Envelope open={open} invite={!peeked} question={copy.isQuestion || copy.ruler !== undefined || copy.news !== undefined}>
              <SecretCard copy={copy} />
            </Envelope>
          </span>
        </button>
      </div>

      <span role="status" className="sr-only">
        {open ? sayCard(copy) : ""}
      </span>

      {/* The instruction gives its place to the button once somebody has looked. */}
      <div className="grid h-17 w-full max-w-md grid-cols-1 place-items-center flat:col-start-2 flat:row-start-2">
        {my.isReady ? (
          <Waiting />
        ) : peeked && waits ? (
          <m.div
            className="w-full"
            initial={{ scale: 0.8, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 460, damping: 19 }}
          >
            <Button size="lg" className="w-full" pending={sending} onClick={() => void ready({ seenAt: round.phaseStartedAt })}>
              {action}
            </Button>
          </m.div>
        ) : (
          <m.p
            key={taps}
            initial={false}
            animate={taps > 0 ? { x: [0, -9, 8, -4, 0] } : undefined}
            transition={{ duration: 0.35 }}
            className="display display-shadow text-center text-4xl sm:text-5xl flat:text-3xl"
          >
            {open ? "Solte para fechar" : taps > 0 ? "Segura firme!" : "Segure para espiar"}
          </m.p>
        )}
      </div>

      <div className={cn("flat:col-start-2 flat:row-start-3 flat:flex flat:justify-center", aside ? "flex w-full max-w-md items-center justify-between gap-3 pt-1.5 flat:justify-between" : "contents")}>
        <p className="flex min-h-11 items-center gap-1.5 text-base text-sand sm:text-lg flat:pt-1 flat:leading-tight">
          <span>{aside ? (latched ? "Psiu!" : "ou") : latched ? "Cuidado com quem está do lado." : peeked ? "Esqueceu? Segure, ou" : "ou"}</span>
          <button
            type="button"
            aria-pressed={latched}
            onClick={toggle}
            className="-mx-1 min-h-11 rounded-paper px-1 font-semibold text-paper underline decoration-tungsten decoration-2 underline-offset-4"
          >
            {latched ? "Fechar" : "abra com um toque"}
          </button>
        </p>
        {aside}
      </div>
    </div>
  );
}

function useMissing() {
  const { round, me, nameOf } = useRound();
  const missing = round.gate.eligibleIds.filter((id) => !round.gate.doneIds.includes(id) && id !== me.id);
  return { names: missing.map((id) => nameOf(id)), done: round.gate.doneIds.length, total: round.gate.eligibleIds.length };
}

function Waiting() {
  const { names } = useMissing();
  return (
    <m.p
      role="status"
      initial={{ scale: 0.92, y: 8 }}
      animate={{ scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className="max-w-full text-center"
    >
      <span className="display block text-3xl text-mint">Tá na cabeça</span>
      <span className="mt-1 block truncate text-base font-medium sm:text-lg">
        {names.length === 0
          ? "Todo mundo decorou. Vamos!"
          : `${names.length > 1 ? "Faltam" : "Falta"} ${joinNames(names)}`}
      </span>
    </m.p>
  );
}

/** Nothing to open: the sealed envelope is all the audience gets. */
export function Audience({ sign }: { sign?: ReactNode }) {
  const { my, round } = useRound();
  const { done, total } = useMissing();
  return (
    <div className="relative mx-auto flex h-full max-w-3xl flex-col items-center px-4 pb-6">
      <Limelight />
      {sign}
      {round.scale ? <ScaleSign scale={round.scale} slim className="mt-1 max-w-xl shrink-0" /> : null}
      <div className={cn("relative grid w-full min-h-0 flex-1 place-items-center opacity-90", styles.scene)}>
        <Envelope open={false} />
      </div>
      <div className="grid gap-1 text-balance text-center">
        <p className="display display-shadow text-3xl sm:text-4xl">Cada envelope, um segredo</p>
        <p className="text-lg text-sand">
          {my.role === "master" ? "Você já sabe demais." : "Da plateia ninguém lê."} {done} de {total} já decoraram.
        </p>
      </div>
    </div>
  );
}
