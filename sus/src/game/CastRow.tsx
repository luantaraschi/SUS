"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { CSSProperties } from "react";
import type { PlayerId, PublicPlayer } from "../../convex/game/types";
import { cn } from "@/lib/cn";
import { CastMember, type CastMemberProps } from "./CastMember";
import css from "./cast.module.css";

/**
 * The troupe behind the ledge at the bottom of the screen. Up to six in one
 * line on phones; more than that and the rest stands on a bench behind.
 */
export function CastRow({
  players,
  meId,
  doneIds = [],
  propsFor,
  slim = false,
  isLit = false,
  className,
}: {
  players: PublicPlayer[];
  meId: PlayerId;
  doneIds?: PlayerId[];
  propsFor?: (player: PublicPlayer) => Partial<CastMemberProps>;
  /** On phones, one line of heads without names, however many they are. */
  slim?: boolean;
  /** Heads that carry bulbs: they may not overlap, so `slim` keeps the second bench. */
  isLit?: boolean;
  className?: string;
}) {
  const rows = players.length > 6 ? 2 : 1;
  const columns = Math.max(4, Math.ceil(players.length / rows));
  return (
    <div className={cn("relative w-full short:hidden", className)}>
      <ul
        aria-label="Quem está na mesa"
        style={{ "--phone": columns, "--wide": Math.max(6, players.length) } as CSSProperties}
        className={cn("mx-auto flex max-w-6xl flex-wrap-reverse justify-center px-2 pb-1", slim && css.slim, slim && rows > 1 && (isLit ? css.benches : css.crowd))}
      >
        <AnimatePresence initial={false}>
          {players.map((player) => (
            <m.li
              key={player.id}
              initial={{ y: "70%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "70%", opacity: 0, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
              className="-mb-1 w-[min(5.6rem,100%/var(--phone))] px-0.5 sm:w-[min(8.5rem,100%/var(--wide))]"
            >
              <CastMember
                player={player}
                isMe={player.id === meId}
                done={doneIds.includes(player.id)}
                sizes="136px"
                {...propsFor?.(player)}
              />
            </m.li>
          ))}
        </AnimatePresence>
      </ul>
      <Ledge />
    </div>
  );
}

/** The wooden counter the puppets lean on. */
export function Ledge({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative z-1 h-[max(2.2rem,env(safe-area-inset-bottom))] w-full bg-velvet-deep bg-[url(/art/stage/bancada.webp)] bg-[length:auto_100%] bg-top bg-repeat-x sm:h-12",
        className,
      )}
    />
  );
}
