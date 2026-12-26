"use client";

import { Bot, Check, Crown, WifiOff } from "lucide-react";
import * as m from "motion/react-m";
import type { PublicPlayer } from "../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";

export type CastMemberProps = {
  player: PublicPlayer;
  isMe?: boolean;
  pose?: "base" | "flagra";
  talking?: boolean;
  eager?: boolean;
  /** Pushes the puppet into the dark while somebody else has the light. */
  dim?: boolean;
  /** Green check: confirmed, answered, voted. Never says what. */
  done?: boolean;
  /** Small text on the name tag, e.g. "mestre". */
  note?: string;
  showName?: boolean;
  showCrown?: boolean;
  className?: string;
  sizes?: string;
};

const TRAVEL = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;

/**
 * A player on stage. The shared `layoutId` makes the same puppet walk from the
 * ledge to the ballot to the podium as phases change, so render each player at
 * most once at a time. `data-player-id` is where bubbles and tomatoes land.
 */
export function CastMember({
  player,
  isMe = false,
  pose,
  talking,
  eager,
  dim = false,
  done = false,
  note,
  showName = true,
  showCrown = false,
  className,
  sizes,
}: CastMemberProps) {
  const away = !player.isOnline && !player.isBot;
  return (
    <m.div
      layoutId={`cast-${player.id}`}
      layout="position"
      transition={TRAVEL}
      data-player-id={player.id}
      className={cn("relative flex w-full flex-col items-center", className)}
    >
      <div
        className={cn(
          "relative w-full transition-[opacity,filter] duration-500",
          dim && "opacity-45 brightness-60",
          away && "opacity-50 grayscale",
        )}
      >
        <Puppet
          seed={player.avatar.seed}
          imageUrl={player.avatar.imageUrl}
          pose={pose}
          talking={talking}
          eager={eager}
          idle={!away}
          sizes={sizes}
        />
        {done ? (
          <m.span
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: -8 }}
            transition={{ type: "spring", stiffness: 520, damping: 18 }}
            className="absolute right-[4%] top-[6%] grid size-[max(1.4rem,26%)] max-h-9 max-w-9 place-items-center rounded-full bg-mint text-ink shadow-[0_0.15rem_0_var(--color-mint-deep)]"
          >
            <Check className="size-3/5" strokeWidth={4} aria-hidden />
          </m.span>
        ) : null}
        {showCrown && player.isHost ? (
          <Crown aria-hidden className="absolute left-[6%] top-[4%] size-5 -rotate-20 fill-tungsten text-tungsten-deep" />
        ) : null}
      </div>
      {showName ? (
        <span
          className={cn(
            "relative z-1 -mt-3 flex max-w-full -rotate-1 items-center gap-1 rounded-[0.25rem] bg-paper px-2 py-0.5 text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)]",
            isMe && "bg-tungsten shadow-[0_0.12rem_0_var(--color-tungsten-deep)]",
          )}
        >
          {player.isBot ? <Bot className="size-3.5 shrink-0" aria-label="bot" /> : null}
          {away ? <WifiOff className="size-3.5 shrink-0" aria-label="sem conexão" /> : null}
          <span className="truncate text-sm font-bold leading-tight">{player.name}</span>
          {note ? <span className="shrink-0 text-sm font-medium leading-tight opacity-70">{note}</span> : null}
        </span>
      ) : null}
      <span className="sr-only">
        {done ? "pronto" : ""} {player.isHost ? "host" : ""} {isMe ? "você" : ""}
      </span>
    </m.div>
  );
}
