"use client";

import { Menu } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Countdown, IconButton } from "@/ui";
import { useRound } from "./GameProvider";
import { Bulbs } from "./lives/Bulbs";

const GameMenu = dynamic(() => import("./GameMenu").then((mod) => mod.GameMenu), { ssr: false });

/**
 * Time, where we are, and two round buttons: talk and menu. The talk button is
 * drawn by <SocialLayer>, so the bar only keeps its place free.
 */
export function TopBar({ title }: { title: string }) {
  const { round, room } = useRound();
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  // While somebody speaks, their turn is the clock that matters.
  const turn = round.speaking;
  const startedAt = turn ? turn.turnStartedAt : round.phaseStartedAt;
  const endsAt = turn ? turn.turnEndsAt : round.phaseEndsAt;

  return (
    <header className="absolute inset-x-0 top-0 z-1 flex items-center gap-2.5 px-3 pb-1 pt-[max(0.6rem,env(safe-area-inset-top))] sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-3 sm:px-6 sm:pt-4">
      {/* The set has gold fringe and lamps up here: a soft shadow keeps the words legible. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-2 left-0 -z-1 h-[150%] w-full bg-[radial-gradient(60%_70%_at_34%_30%,rgb(14_6_8/0.86),rgb(14_6_8/0.55)_55%,transparent)] sm:left-1/2 sm:w-[44rem] sm:-translate-x-1/2 sm:bg-[radial-gradient(50%_56%_at_50%_34%,rgb(14_6_8/0.9),rgb(14_6_8/0.62)_50%,transparent)]"
      />
      {endsAt ? <Countdown key={endsAt} startedAt={startedAt} endsAt={endsAt} /> : <span className="h-14 max-sm:w-1" />}
      <div className="min-w-0 flex-1 sm:text-center">
        <h1 className={cn("display display-shadow truncate text-[min(6.7vw,1.9rem)] sm:text-4xl", round.city && "max-[22rem]:text-[5.6vw]")}>{title}</h1>
        <p className={cn("text-base font-medium leading-tight text-sand", round.city && "max-[24rem]:text-sm max-[24rem]:leading-tight")}>
          {round.city ? <CityClock /> : `Rodada ${round.number}`}
          {round.city ? null : round.lives ? <StillLit count={round.lives.filter(({ left, lost }) => left > 0 || (lost && round.phase === "reveal")).length} /> : ` de ${room.settings.rounds}`}
        </p>
      </div>
      <div className="flex w-[6.1rem] shrink-0 justify-end sm:w-auto">
        <IconButton
          label="Menu da partida"
          onClick={() => {
            setTouched(true);
            setOpen(true);
          }}
        >
          <Menu className="size-5" strokeWidth={3} />
        </IconButton>
      </div>
      {touched ? <GameMenu open={open} onOpenChange={setOpen} /> : null}
    </header>
  );
}

/** Which night or day it is and how many the table still counts in, or which city when there are more. */
function CityClock() {
  const { round, room } = useRound();
  const { night, fallen } = round.city!;
  const when = night === 0 ? "Antes da primeira noite" : round.phase === "results" ? `Durou ${night} ${night === 1 ? "noite" : "noites"}` : `${round.phase === "night" ? "Noite" : "Dia"} ${night}`;
  if (room.settings.rounds > 1) return `Cidade ${round.number} de ${room.settings.rounds}, ${when.toLowerCase()}`;
  const left = round.participantIds.filter((id) => !fallen.some((entry) => entry.playerId === id)).length;
  if (night === 0 || round.phase === "results") return when;
  return (
    <>
      {when}, {left}
      <span className="max-[22rem]:hidden"> na cidade</span>
      <span className="min-[22rem]:hidden"> {left === 1 ? "vivo" : "vivos"}</span>
    </>
  );
}

/** How many are left: in the reveal a blank only counts once the paper was read. On a phone the bulb stands for the word. */
function StillLit({ count }: { count: number }) {
  return (
    <span className="whitespace-nowrap">
      <span aria-hidden>
        <Bulbs left={1} total={1} className="mx-1.5 inline-block align-[-0.15em]" />
      </span>
      <span className="sr-only">, </span>
      {count}
      <span className="max-sm:sr-only"> de pé</span>
    </span>
  );
}
