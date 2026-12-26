"use client";

import { api } from "../../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button } from "@/ui";
import { useGameMutation, useRound } from "../../GameProvider";
import { listNames, nameOf } from "./people";

/** Everybody confirms, then the show goes on. The host does not have to wait. */
export function ReadyBar({ isLastRound, shown }: { isLastRound: boolean; shown: boolean }) {
  const game = useRound();
  const { round, my, me, isHost } = game;
  const [confirm, confirming] = useGameMutation(api.game.match.ready);
  const [skip, skipping] = useGameMutation(api.game.match.hostSkip);
  const isAsked = round.gate.eligibleIds.includes(me.id);
  const missing = round.gate.eligibleIds.filter((id) => !round.gate.doneIds.includes(id) && id !== me.id);
  const names = missing.length > 3 ? [...missing.slice(0, 2).map((id) => nameOf(game, id)), `mais ${missing.length - 2}`] : missing.map((id) => nameOf(game, id));
  const next = isLastRound ? "o pódio" : "a próxima";

  return (
    // Its place is kept, but nobody is invited to leave before the answer.
    <div
      inert={!shown}
      className={cn(
        "relative z-1 bg-linear-to-t from-ink from-70% to-transparent px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-5 transition-opacity duration-400 short:pb-2.5 short:pt-2.5",
        !shown && "opacity-0",
      )}
    >
      <div
        className={cn(
          "mx-auto flex min-h-16 max-w-xl items-center justify-center gap-3 transition-transform duration-400 ease-pop",
          !shown && "scale-85",
        )}
      >
        {isAsked && !my.isReady ? (
          <Button
            size="lg"
            silent
            pending={confirming}
            className="w-full"
            onClick={() => {
              playSfx("ready");
              buzz(20);
              void confirm({ seenAt: round.phaseStartedAt });
            }}
          >
            {isLastRound ? "Bora pro pódio" : "Bora pra próxima"}
          </Button>
        ) : (
          <>
            <p role="status" className="min-w-0 text-lg font-medium leading-snug text-balance">
              {missing.length > 0 ? `Esperando ${listNames(names)}` : `Já vem ${next}`}
            </p>
            {isHost ? (
              <Button tone="tungsten" pending={skipping} className="shrink-0" onClick={() => void skip({ seenAt: round.phaseStartedAt })}>
                Seguir já
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
