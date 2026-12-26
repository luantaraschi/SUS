"use client";

import { Menu } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Countdown, IconButton } from "@/ui";
import { useRound } from "./GameProvider";

const GameMenu = dynamic(() => import("./GameMenu").then((mod) => mod.GameMenu), { ssr: false });

/** Time on the left, where we are in the middle, menu on the right. */
export function TopBar({ title }: { title: string }) {
  const { round, room } = useRound();
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  // While somebody speaks, their turn is the clock that matters.
  const turn = round.speaking;
  const startedAt = turn ? turn.turnStartedAt : round.phaseStartedAt;
  const endsAt = turn ? turn.turnEndsAt : round.phaseEndsAt;

  return (
    <header className="relative flex items-center justify-between gap-3 px-3 pb-1 pt-[max(0.6rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
      <div className="size-14">
        {endsAt ? <Countdown key={endsAt} startedAt={startedAt} endsAt={endsAt} /> : null}
      </div>
      <div className="min-w-0 text-center">
        <h1 className="display display-shadow truncate text-3xl sm:text-4xl">{title}</h1>
        <p className="text-base font-medium text-sand">
          Rodada {round.number} de {room.settings.rounds}
        </p>
      </div>
      <div className="grid size-14 place-items-center">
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
