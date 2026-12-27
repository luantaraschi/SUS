"use client";

import { Bot, Check, WifiOff } from "lucide-react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import type { PublicPlayer } from "../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import css from "./cast.module.css";
import { Bulbs } from "./lives/Bulbs";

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
  /** Out of the city: see-through, pale and off the ground. */
  isGhost?: boolean;
  /** Pinned over the name, e.g. what a ghost can read about somebody. */
  badge?: ReactNode;
  /** Knockout modes: their bulbs, over the name. They take no height, so the row never grows. */
  lives?: { left: number; total: number; isJuror?: boolean; popping?: boolean };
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
  isGhost = false,
  badge,
  lives,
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
            away && !isGhost && "opacity-50 grayscale",
            isGhost && css.ghost,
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
      </m.div>
      {lives ? (
        <span className="relative z-1 flex h-0 items-end">
          <span
            data-lives
            className={cn(
              "flex items-center rounded-full bg-ink/90 px-[0.45em] py-[0.2em] leading-none shadow-[0_0_0_1px_rgb(255_240_214/0.16)]",
              lives.total > 3 ? "text-[clamp(0.6rem,9cqi,1.3rem)]" : "text-[clamp(0.75rem,11cqi,1.5rem)]",
              showName ? "mb-3.5 @max-[5rem]:mb-1.5" : "mb-0.5",
            )}
          >
            {lives.isJuror ? (
              <span className="text-[max(0.75rem,0.9em)] font-semibold text-sand">júri</span>
            ) : (
              <Bulbs {...lives} />
            )}
          </span>
        </span>
      ) : null}
      {badge ? <span className="relative z-2 flex h-0 max-w-full items-end">{badge}</span> : null}
      {showName ? (
        <span
          data-name-tag
          className={cn(
            "relative z-1 -mt-3 flex max-w-full -rotate-1 items-center gap-1 rounded-[0.25rem] bg-paper px-1.5 py-0.5 text-sm font-bold leading-tight text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)]",
            "@max-[5rem]:-mt-2.5 @max-[5rem]:px-1 @max-[5rem]:tracking-tight @min-[8rem]:px-2 @min-[8rem]:text-base",
            // A small face has no room for the name and the bulbs both.
            lives && "@max-[5rem]:-mt-1",
            isMe && "bg-tungsten shadow-[0_0.12rem_0_var(--color-tungsten-deep)]",
            isGhost && "opacity-70",
            isMaster && "bg-velvet text-paper shadow-[0_0.12rem_0_var(--color-velvet-deep)]",
          )}
        >
          {player.isBot ? <Bot className="size-3.5 shrink-0 @max-[5rem]:hidden" aria-label="bot" /> : null}
          <span className="truncate">{player.name}</span>
          {isMaster ? <span aria-hidden className="shrink-0 font-medium @max-[7rem]:hidden">mestre</span> : null}
        </span>
      ) : null}
      <span className="sr-only">
        {isMaster ? "mestre" : ""} {isGhost ? "fantasma" : ""} {done ? "pronto" : ""} {away ? "sem conexão" : ""} {player.isBot ? "bot" : ""}{" "}
        {player.isHost ? "host" : ""} {isMe ? "você" : ""}
      </span>
    </div>
  );
}
