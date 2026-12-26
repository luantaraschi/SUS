"use client";

import { Crown, Pencil, Plus, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { PlayerId, PublicPlayer } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { resolveCast, stage } from "@/stage";
import { CastMember } from "../CastMember";
import css from "./lobby.module.css";

const SLIDE = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;
/** When a newcomer's head clears the counter. */
const POP_MS = 220;

/**
 * Whoever has arrived, standing behind the counter. People come up from below
 * it and drop back down when they leave. Later arrivals stand further back.
 */
export function Troupe({
  players,
  meId,
  isHost,
  canAddBot,
  onEditMe,
  onAddBot,
  onRemoveBot,
  className,
}: {
  players: PublicPlayer[];
  meId: PlayerId;
  isHost: boolean;
  canAddBot: boolean;
  onEditMe: () => void;
  onAddBot: () => void;
  onRemoveBot: (player: PublicPlayer) => void;
  className?: string;
}) {
  // The first lot rises one after the other; later arrivals come up at once.
  const [opening] = useState(() => new Map(players.map((player, index) => [player.id, 350 + index * 80])));
  useArrivals(players, meId);
  const list = useRef<HTMLUListElement>(null);
  useSmoothResize(list);

  const count = players.length + (canAddBot ? 1 : 0);
  const half = Math.ceil(count / 2);
  const tall = tallColumns(count);
  const grid = seating(count, {
    short: count <= 5 ? count : half,
    medium: count <= 6 ? tall : half,
    tall,
    wide: count <= 6 ? count : half,
  });

  return (
    <div className={cn(css.house, className)}>
    <ul ref={list} aria-label="Quem está na mesa" style={grid} className={cn("relative flex flex-wrap-reverse justify-center", css.troupe)}>
      <AnimatePresence initial={false} mode="popLayout">
        {players.map((player, index) => {
          const isMe = player.id === meId;
          return (
            <m.li
              key={player.id}
              layout="position"
              transition={SLIDE}
              exit={{ y: "125%", rotate: index % 2 ? 16 : -16, transition: { duration: 0.42, ease: [0.5, 0, 0.9, 0.4] } }}
              style={{ zIndex: count - index }}
              className="relative px-0.5"
            >
              <div className={css.rise} style={{ animationDelay: `${opening.get(player.id) ?? 0}ms` }}>
                <div data-resize className={css.squash}>
                  <CastMember player={player} isMe={isMe} sizes="(min-width: 64rem) 304px, 192px" />
                  {player.isHost ? <Crown aria-hidden className={css.crown} strokeWidth={2.2} /> : null}
                  {isMe ? (
                    <button
                      type="button"
                      aria-label={`Trocar seu nome e boneco. Agora: ${player.name}`}
                      title="Trocar nome e boneco"
                      onClick={() => {
                        playSfx("tap");
                        onEditMe();
                      }}
                      className="absolute inset-0 z-2 rounded-felt"
                    />
                  ) : null}
                  {isHost && player.isBot ? (
                    <button
                      type="button"
                      aria-label={`Tirar o bot ${player.name}`}
                      title="Tirar o bot"
                      onClick={() => onRemoveBot(player)}
                      className="absolute inset-0 z-2 rounded-felt"
                    >
                      <Badge className="bg-paper text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)]">
                        <X className="size-3/5" strokeWidth={4} />
                      </Badge>
                    </button>
                  ) : null}
                  {isMe ? (
                    <Badge className="bg-tungsten text-ink shadow-[0_0.12rem_0_var(--color-tungsten-deep)]">
                      <Pencil className="size-3/5" strokeWidth={3} />
                    </Badge>
                  ) : null}
                </div>
              </div>
            </m.li>
          );
        })}
        {canAddBot ? (
          <m.li key="empty-seat" layout="position" transition={SLIDE} exit={{ y: "125%", transition: { duration: 0.25 } }} className="relative px-0.5">
            <button
              type="button"
              aria-label="Pôr um bot na mesa"
              title="Pôr um bot na mesa"
              onClick={() => {
                playSfx("tap");
                onAddBot();
              }}
              className="group flex w-full flex-col items-center rounded-felt"
            >
              <span className="flex aspect-square w-full items-end justify-center">
                <span className={css.seat}>
                  <Plus aria-hidden className="size-7 transition-transform duration-200 ease-pop group-hover:rotate-90 group-active:scale-75" strokeWidth={3} />
                </span>
              </span>
              <span className="relative z-1 -mt-3 rounded-[0.25rem] bg-backstage-high px-2 py-0.5 text-sm font-bold leading-tight text-paper shadow-[0_0.12rem_0_#170a0d]">
                Bot
              </span>
            </button>
          </m.li>
        ) : null}
      </AnimatePresence>
    </ul>
    </div>
  );
}

/** Tall phones have height to spare, so fewer columns means bigger puppets. */
function tallColumns(count: number) {
  if (count <= 3) return count;
  if (count === 4) return 2;
  if (count <= 6) return 3;
  // Nine and ten fill the width in two rows; three short rows would be a tower.
  return count === 9 || count === 10 ? 5 : 4;
}

/** Which screen gets which is decided in lobby.module.css. */
function seating(count: number, columns: Record<"short" | "medium" | "tall" | "wide", number>) {
  return Object.fromEntries(
    Object.entries(columns).flatMap(([screen, cols]) => [
      [`--cols-${screen}`, Math.max(1, cols)],
      [`--rows-${screen}`, Math.ceil(count / Math.max(1, cols))],
    ]),
  ) as CSSProperties;
}

function Badge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute right-[4%] top-[6%] z-3 grid size-6 place-items-center rounded-full", className)}
    >
      {children}
    </span>
  );
}

/**
 * One more person can make everybody smaller. Motion slides the puppets to
 * their new places; this shrinks or grows them on the way.
 */
function useSmoothResize(list: RefObject<HTMLUListElement | null>) {
  const width = useRef(0);
  useLayoutEffect(() => {
    const items = list.current?.children;
    const next = items?.length ? (items[0] as HTMLElement).offsetWidth : 0;
    const before = width.current;
    width.current = next;
    if (!before || !next || Math.abs(before - next) < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let live = true;
    // Still before the paint, but after Motion has measured the new layout.
    afterMicrotasks(3, () => {
      if (!live) return;
      for (const puppet of list.current?.querySelectorAll("[data-resize]") ?? []) {
        puppet.animate([{ transform: `scale(${before / next})` }, { transform: "none" }], {
          duration: 480,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      }
    });
    return () => {
      live = false;
    };
  });
}

function afterMicrotasks(turns: number, run: () => void) {
  queueMicrotask(() => (turns > 1 ? afterMicrotasks(turns - 1, run) : run()));
}

/** Sound and a puff of felt for whoever comes in, a thud for whoever goes. */
function useArrivals(players: PublicPlayer[], meId: PlayerId) {
  const known = useRef<Map<PlayerId, PublicPlayer> | null>(null);
  useEffect(() => {
    const before = known.current;
    const now = new Map(players.map((player) => [player.id, player]));
    known.current = now;
    if (!before) return;

    const arrived = players.filter((player) => !before.has(player.id) && player.id !== meId);
    if ([...before.keys()].some((id) => !now.has(id))) playSfx("leave");
    if (arrived.length === 0) return;
    playSfx("join");
    // No cleanup on purpose: another arrival right after must not cancel this.
    setTimeout(() => {
      for (const player of arrived) {
        const spot = document.querySelector(`[data-player-id="${player.id}"]`)?.getBoundingClientRect();
        if (!spot) continue;
        stage.burst("fluff", {
          x: spot.left + spot.width / 2,
          y: spot.top + spot.height * 0.7,
          amount: 14,
          colors: [resolveCast(player.avatar.seed).tint, "#fff0d6"],
        });
      }
    }, POP_MS);
  }, [players, meId]);
}
