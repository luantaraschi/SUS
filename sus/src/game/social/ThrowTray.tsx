"use client";

import { Popover } from "@base-ui/react/popover";
import { useRef } from "react";
import type { PublicPlayer } from "../../../convex/game/types";
import { THROWS, type ThrowId } from "./catalog";
import { ThrowArt } from "./FeltIcon";
import { puppetOf } from "./follow";

export function ThrowTray({ onPick }: { onPick: (id: ThrowId) => void }) {
  return (
    <div role="group" aria-label="O que jogar" className="flex justify-between">
      {THROWS.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onPick(item.id)}
          className="group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-paper py-1 text-sm font-semibold text-paper"
        >
          <ThrowArt
            id={item.id}
            className="size-11 transition-transform duration-200 ease-pop group-hover:-translate-y-1 group-hover:-rotate-8 group-active:translate-y-0.5 group-active:scale-85 group-active:duration-50 sm:size-12"
          />
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Opens right over the puppet that was tapped. */
export function ThrowMenu({ target, open, onClose, onPick }: { target: PublicPlayer | null; open: boolean; onClose: () => void; onPick: (id: ThrowId) => void }) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next) return;
        // Tapping another puppet moves the menu there instead of closing it.
        const hit = details.reason === "outside-press" && details.event.target;
        if (hit instanceof Element && hit.closest("[data-player-id]")) return;
        onClose();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={() => (target ? puppetOf(target.id) : null)}
          side="top"
          sideOffset={6}
          collisionPadding={8}
          className="z-front transition-transform duration-300 ease-stage"
        >
          <Popover.Popup ref={popup} initialFocus={popup} className="felt felt-dark w-[min(21rem,calc(100vw-1rem))] origin-(--transform-origin) px-3 pb-3 pt-3.5 outline-none transition-[transform,opacity] duration-300 ease-pop data-starting-style:translate-y-4 data-starting-style:scale-75 data-starting-style:opacity-0 data-ending-style:scale-85 data-ending-style:opacity-0 data-ending-style:duration-120 data-ending-style:ease-in">
            <div className="relative z-1">
              <Popover.Title className="display mb-1.5 truncate px-1 text-center text-2xl">{target ? `Jogar em ${target.name}` : ""}</Popover.Title>
              <ThrowTray onPick={onPick} />
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
