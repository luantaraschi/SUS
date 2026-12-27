"use client";

import { Share2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Button } from "@/ui";
import { Ledge } from "../CastRow";
import { useGame } from "../GameProvider";
import { modeInfo } from "../modes";
import css from "./lobby.module.css";

/** The front of the counter: who we wait for, and the way into the show. */
export function Counter({
  starting,
  onStart,
  onShare,
}: {
  starting: boolean;
  onStart: () => void;
  onShare: () => void;
}) {
  const { room, me, players, isHost } = useGame();
  const { ready, reason } = room.readiness;
  const host = players.find((player) => player.isHost);
  const isFull = players.length - players.filter((player) => player.isSpectator).length >= room.settings.maxPlayers;
  const audience = players.filter((player) => player.isSpectator && player.id !== me.id).length;
  useReadyChime(isHost && ready);

  const missing = reason ? (/[.!?]$/.test(reason) ? reason : `${reason}.`) : null;
  let status: string;
  if (me.isSpectator) status = isFull ? "Mesa cheia. Se vagar lugar, você entra." : "Você entra em cena quando começar.";
  else if (isHost) status = missing ?? modeInfo(room.modeId).needs ?? "Mesa pronta. É com você.";
  else if (host && !host.isOnline) status = `${host.name} caiu. Vamos ver se volta.`;
  else status = `${host?.name ?? "O host"} manda no show. ${missing ?? "Já dá para começar."}`;

  const invite = isFull ? null : (
    <Button tone={ready ? "dark" : "tungsten"} size="lg" className="flex-1 whitespace-nowrap px-4 text-2xl" icon={<Share2 aria-hidden className="size-5" strokeWidth={3} />} onClick={onShare}>
      Chamar gente
    </Button>
  );

  return (
    <footer className="relative z-1">
      <Ledge className="h-6 short:h-4 [@media(min-height:50rem)]:h-9 sm:h-12" />
      {/* Same height with or without buttons, so nothing jumps when the last seat fills. */}
      <div className="flex min-h-[7.1rem] flex-col justify-center bg-ink px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-1.5 sm:px-8 lg:grid lg:min-h-0 lg:grid-cols-[1fr_24rem_1fr] lg:items-center lg:gap-8 lg:pb-5 lg:pt-3 short:min-h-0 short:flex-row short:items-center short:justify-center short:gap-5 short:pb-2.5 short:pt-1.5">
        <p aria-live="polite" key={status} className={cn("pb-1.5 text-center short:pb-0 text-base leading-snug text-paper lg:pb-0 lg:text-right lg:text-xl lg:only:col-span-3 only:pb-0 lg:only:py-4 lg:only:text-center", css.caption)}>
          {status}
          {audience > 0 ? <span className="text-sand"> {audience} na plateia.</span> : null}
        </p>
        {invite || isHost ? (
          <div className="mx-auto flex w-full max-w-md gap-3 lg:max-w-none short:mx-0 short:max-w-sm short:*:min-h-12">
            {!isHost || !ready ? invite : null}
            {isHost ? (
              <Button
                key={String(ready)}
                size="lg"
                tone={ready ? "tomato" : "dark"}
                disabled={!ready}
                pending={starting}
                onClick={onStart}
                className={cn("whitespace-nowrap", ready ? cn("flex-1", css.hop) : "px-5 text-2xl disabled:opacity-70")}
              >
                Começar
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </footer>
  );
}

/** Tells the host, who may be looking at the table and not at the phone. */
function useReadyChime(ready: boolean) {
  const before = useRef(ready);
  useEffect(() => {
    if (ready && !before.current) playSfx("ready", { delay: 0.35 });
    before.current = ready;
  }, [ready]);
}
