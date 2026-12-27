"use client";

import { useEffect, useRef } from "react";
import type { StageEvent } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { Sheet } from "@/ui";
import type { Game } from "../GameProvider";
import { narrate, reactionOf } from "./catalog";
import { TalkLine } from "./Composer";
import { ReactionArt } from "./FeltIcon";
import type { Send } from "./useSocial";

export type HistoryProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  events: readonly StageEvent[];
  game: Game;
  draft: string;
  onDraft: (text: string) => void;
  send: Send;
  setTyping: (on: boolean) => void;
  isGhostly: boolean;
};

/** The last few things said and thrown, for whoever looked away. */
export function History({ open, onOpenChange, events, game, ...line }: HistoryProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={line.isGhostly ? "Conversa do além" : "A conversa"}
      description={line.isGhostly ? "Os vivos não leem o que você escreve aqui." : undefined}
      footer={<TalkLine {...line} />}
      className="no-scrollbar"
    >
      <Log events={events} game={game} />
    </Sheet>
  );
}

function Log({ events, game }: { events: readonly StageEvent[]; game: Game }) {
  const end = useRef<HTMLLIElement>(null);
  const last = events.at(-1)?.id;
  useEffect(() => {
    // Braces matter: newer browsers return a promise here.
    end.current?.scrollIntoView({ block: "end" });
  }, [last]);

  if (events.length === 0) {
    return <p className="py-8 text-center text-lg text-sand">Ninguém abriu a boca ainda. Suspeito.</p>;
  }
  return (
    <ul role="log" aria-live="polite" aria-label="Conversa da mesa" className="flex flex-col gap-1.5 pb-1">
      {events.map((event, index) => {
        if (event.kind !== "text") {
          const text = narrate(event, game.nameOf);
          const reaction = event.kind === "emoji" ? reactionOf(event.text) : undefined;
          return text ? (
            <li key={event.id} className="flex items-center justify-center gap-2 py-0.5 text-center text-base text-sand">
              {text}
              {reaction ? <ReactionArt id={reaction.id} className="size-6 shrink-0" /> : null}
            </li>
          ) : null;
        }
        const mine = event.playerId === game.me.id;
        const before = events[index - 1];
        const follows = before?.kind === "text" && before.playerId === event.playerId;
        const author = game.player(event.playerId);
        return (
          <li key={event.id} className={cn("flex items-end gap-2", mine && "flex-row-reverse", !follows && "mt-2")}>
            {mine ? null : (
              <span className="w-11 shrink-0">
                {author && !follows ? <Puppet seed={author.avatar.seed} imageUrl={author.avatar.imageUrl} idle={false} sizes="44px" /> : null}
              </span>
            )}
            <div className={cn("max-w-[78%] rounded-[1rem] px-3.5 py-2 text-ink", event.isGhostly ? "bg-[#cfe0e6]" : mine ? "bg-tungsten" : "bg-paper")}>
              {follows ? <span className="sr-only">{game.nameOf(event.playerId)}</span> : (
                <p className="text-sm font-semibold leading-tight opacity-70">{mine ? "Você" : game.nameOf(event.playerId)}{event.isGhostly ? ", do além" : ""}</p>
              )}
              <p className="text-lg font-medium leading-snug wrap-anywhere">{event.text}</p>
            </div>
          </li>
        );
      })}
      <li ref={end} aria-hidden />
    </ul>
  );
}
