"use client";

import { useState } from "react";
import * as m from "motion/react-m";
import { api } from "../../../../convex/_generated/api";
import type { MatchSummary } from "../../../../convex/game/types";
import { say } from "@/director/audio";
import { buzz, Puppet } from "@/stage";
import { Button, Confirm } from "@/ui";
import { useGame, useGameMutation } from "../../GameProvider";
import { HubLink } from "../../HubLink";
import { ShareButton } from "./ShareButton";

/** What happens next: again, back to the room, or tell everybody. */
export function EncoreBar({ match }: { match: MatchSummary }) {
  const { me, isHost, players, room } = useGame();
  const [ask, asking] = useGameMutation(api.game.match.rematch);
  const [leave, leaving] = useGameMutation(api.game.match.backToLobby);
  const [isLeaving, setLeaving] = useState(false);
  const fans = players.filter((player) => match.rematchIds.includes(player.id));
  const isIn = match.rematchIds.includes(me.id);
  const missing = Math.max(0, match.rematchNeeded - fans.length);

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="flex min-h-13 items-end short:min-h-11 justify-center gap-3" role="status">
        {fans.length > 0 ? (
          <span aria-hidden className="flex">
            {fans.slice(0, 7).map((player) => (
              <m.span
                key={player.id}
                initial={{ y: "80%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className="-ml-3 w-12 first:ml-0"
              >
                <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} sizes="48px" />
              </m.span>
            ))}
          </span>
        ) : null}
        <p className="pb-1.5 text-base font-medium leading-snug">
          {me.isSpectator
            ? "Você entra na próxima. A revanche é com a mesa."
            : missing === 0
              ? (room.readiness.reason ?? "Fechou! Lá vem revanche.")
              : fans.length === 0
                ? `Revanche sai com ${match.rematchNeeded} na mesma vontade`
                : `${fans.length === 1 ? "1 topou" : `${fans.length} toparam`}, ${missing === 1 ? "falta 1" : `faltam ${missing}`}`}
        </p>
      </div>
      {me.isSpectator ? null : (
        <Button
          size="lg"
          tone={isIn ? "mint" : "tomato"}
          pending={asking}
          aria-pressed={isIn}
          className="w-full short:min-h-12"
          onClick={() => {
            if (isIn) return;
            say("rematch");
            buzz(30);
            void ask({});
          }}
        >
          {isIn ? "Você topou!" : "Revanche!"}
        </Button>
      )}
      <div className="mt-3 flex gap-3 short:mt-2">
        <ShareButton match={match} />
        {isHost ? (
          <Button tone="dark" size="sm" pending={leaving} className="min-h-12 flex-1 whitespace-nowrap short:px-2" onClick={() => setLeaving(true)}>
            Voltar pra sala
          </Button>
        ) : null}
      </div>
      <HubLink className="mx-auto mt-2 w-fit" />
      <Confirm
        open={isLeaving}
        onOpenChange={setLeaving}
        title="Voltar pra sala?"
        description="A mesa inteira volta junto, com os mesmos ajustes. O pódio some, mas as vitórias da noite ficam."
        confirmLabel="Voltar"
        cancelLabel="Ficar aqui"
        onConfirm={() => void leave({})}
      />
    </div>
  );
}
