"use client";

import type { CSSProperties, ReactNode } from "react";
import type { Fallen, PublicPlayer } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { CastMember } from "../CastMember";
import css from "./city.module.css";
import { HouseArt, hueOf } from "./Sky";

/** Width over height of casa-1.webp and casa-2.webp. */
export const HOUSE_RATIO = 340 / 409;

/**
 * A cardboard house on a thread, with its owner at the window. Whoever left the
 * city left the light off, and floats over the roof.
 */
export function House({
  player,
  index,
  isMe,
  fallen,
  isPicked = false,
  label,
  onPick,
  badge,
  callers,
  seat,
}: {
  player: PublicPlayer;
  index: number;
  isMe: boolean;
  fallen: Fallen | undefined;
  isPicked?: boolean;
  label: string;
  onPick?: () => void;
  badge?: ReactNode;
  /** What only a ghost sees: who marked this door. */
  callers?: ReactNode;
  /** px */
  seat: number;
}) {
  return (
    <li className="relative" style={{ width: seat }}>
      <span aria-hidden className={cn("absolute bottom-[92%] left-1/2 -z-1 h-screen w-0.5 -translate-x-1/2 opacity-70", css.cord)} />
      <div
        className={cn("group relative px-[4%] pb-1", css.house, isPicked && css.picked, fallen && css.shut)}
        style={{ ...hueOf(index), "--hang": `${6 + (index % 4)}s`, "--late": `${-index * 1.3}s` } as CSSProperties}
      >
        {isPicked ? <span aria-hidden className={cn("absolute -inset-[16%] -z-1", css.halo)} /> : null}
        <div className={cn("relative transition-transform duration-300 ease-pop group-has-[button:active]:scale-95 motion-reduce:transition-none", isPicked && "scale-106")}>
          <HouseArt index={index} className={cn("relative", css.wall)} />
          <span aria-hidden className={cn("absolute left-[28.6%] top-[49.2%] h-[31%] w-[42.8%]", css.lamp)} />
          <div className={cn("absolute left-1/2 -translate-x-1/2", fallen ? "bottom-[52%] w-[52%]" : "bottom-[16%] w-[58%]")}>
            <CastMember player={player} showName={false} isGhost={fallen !== undefined} pose="base" sizes={`${Math.round(seat * 0.6)}px`} />
          </div>
          <span
            data-name-tag
            className={cn(
              "absolute inset-x-0 bottom-[3%] mx-auto w-fit max-w-full -rotate-1 truncate rounded-[0.25rem] bg-paper px-1.5 py-0.5 text-sm font-bold leading-tight text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)] sm:px-2 sm:text-base",
              seat < 96 && "px-1 text-[0.8125rem] tracking-tight",
              isMe && "ring-2 ring-tungsten",
              isPicked && "bg-tungsten shadow-[0_0.12rem_0_var(--color-tungsten-deep)]",
              fallen && "opacity-60",
            )}
          >
            {player.name}
          </span>
          {badge ? <span className={cn("absolute inset-x-0 z-1 flex justify-center", fallen ? "bottom-[calc(3%+1.3rem)] sm:bottom-[calc(3%+1.6rem)]" : "top-[2%]")}>{badge}</span> : null}
          {callers}
        </div>
        {onPick ? <button type="button" aria-pressed={isPicked} aria-label={label} onClick={onPick} className="absolute inset-0 rounded-felt" /> : null}
      </div>
    </li>
  );
}
