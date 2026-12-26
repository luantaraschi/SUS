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
  /** Runs this round: the name comes on velvet. */
  isMaster?: boolean;
  showName?: boolean;
  showCrown?: boolean;
  className?: string;
  sizes?: string;
};

const TRAVEL = { type: "spring", stiffness: 230, damping: 27, mass: 0.9 } as const;

/**
 * A player on stage. The shared `layoutId` makes the same puppet walk from the
 * ledge to the ballot to the podium as phases change, growing or shrinking on
 * the way, so render each player at most once at a time. The name tag stays
 * out of the trip: it waits at the mark. `data-player-id` is where bubbles and
 * tomatoes land.
 */
export function CastMember({
  player,
  isMe = false,
  pose,
  talking,
  eager,
  dim = false,
  done = false,
  isMaster = false,
  showName = true,
  showCrown = false,
  className,
  sizes,
}: CastMemberProps) {
  const away = !player.isOnline && !player.isBot;
  return (
    <div
      data-player-id={player.id}
      className={cn("relative flex w-full flex-col items-center [container-type:inline-size]", className)}
    >
      <m.div layoutId={`cast-${player.id}`} layout transition={TRAVEL} className="relative aspect-square w-full">
        <div
          className={cn(
            "h-full w-full transition-[opacity,filter] duration-500",
            // Not see-through: puppets overlap, and the dark has no holes.
            dim && "brightness-40 saturate-75",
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
        </div>
        {done ? (
          <m.span
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: -8 }}
            transition={{ type: "spring", stiffness: 520, damping: 18 }}
            className="absolute right-[4%] top-[6%] grid size-[max(1.4rem,26%)] max-h-9 max-w-9 place-items-center rounded-full bg-mint text-ink shadow-[0_0.15rem_0_var(--color-mint-deep)]"
          >
            <Check className="size-3/5" strokeWidth={4} aria-hidden />
          </m.span>
        ) : away ? (
          // On the puppet, not on the tag: the name needs every pixel there.
          <span className="absolute right-[4%] top-[6%] grid size-[max(1.4rem,26%)] max-h-9 max-w-9 place-items-center rounded-full bg-backstage-high text-paper">
            <WifiOff className="size-3/5" strokeWidth={2.8} aria-hidden />
          </span>
        ) : null}
        {showCrown && player.isHost ? (
          <Crown aria-hidden className="absolute left-[6%] top-[4%] size-5 -rotate-20 fill-tungsten text-tungsten-deep" />
        ) : null}
      </m.div>
      {showName ? (
        <span
          className={cn(
            "relative z-1 -mt-3 flex max-w-full -rotate-1 items-center gap-1 rounded-[0.25rem] bg-paper px-1.5 py-0.5 text-sm font-bold leading-tight text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)]",
            "@max-[5rem]:-mt-2.5 @max-[5rem]:px-1 @max-[5rem]:tracking-tight @min-[8rem]:px-2 @min-[8rem]:text-base",
            isMe && "bg-tungsten shadow-[0_0.12rem_0_var(--color-tungsten-deep)]",
            isMaster && "bg-velvet text-paper shadow-[0_0.12rem_0_var(--color-velvet-deep)]",
          )}
        >
          {player.isBot ? <Bot className="size-3.5 shrink-0 @max-[5rem]:hidden" aria-label="bot" /> : null}
          <span className="truncate">{player.name}</span>
          {isMaster ? <span aria-hidden className="shrink-0 font-medium @max-[7rem]:hidden">mestre</span> : null}
        </span>
      ) : null}
      <span className="sr-only">
        {isMaster ? "mestre" : ""} {done ? "pronto" : ""} {away ? "sem conexão" : ""} {player.isBot ? "bot" : ""}{" "}
        {player.isHost ? "host" : ""} {isMe ? "você" : ""}
      </span>
    </div>
  );
}
