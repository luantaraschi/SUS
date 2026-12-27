"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { useRound } from "../../GameProvider";
import styles from "./opening.module.css";
import { sayCard, secretCopy } from "./secret";
import { SecretCard } from "./SecretCard";
import { useHold } from "./useHold";

type Spot = { left: number; top: number; width: number; height: number; origin: string };

/** The card floats above the thumb, or below when there is no room up there. */
function spotFor(box: DOMRect): Spot {
  const width = Math.min(340, window.innerWidth - 24);
  const height = Math.round(width * 0.62);
  const centre = box.left + box.width / 2;
  const left = Math.min(Math.max(12, centre - width / 2), window.innerWidth - width - 12);
  const above = box.top - height - 14;
  const isAbove = above > 8;
  return { left, top: isAbove ? above : box.bottom + 14, width, height, origin: `${centre - left}px ${isAbove ? "110%" : "-10%"}` };
}

/**
 * The same hold as the big envelope, small enough to sit next to a button.
 * Renders nothing for whoever has no secret, so it is safe to drop anywhere.
 * Hold to keep the card up; a short tap shows it for a moment by itself.
 */
export function PeekSecret({ className, label = "Espiar" }: { className?: string; label?: string }) {
  const { my, me, room, round, nameOf } = useRound();
  const { open, bind } = useHold({ tapMs: 2600 });
  const [spot, setSpot] = useState<Spot | null>(null);
  const copy = secretCopy(my, room.modeId, (id) => nameOf(id as Parameters<typeof nameOf>[0]), round.scale, me.id);
  if (!copy) return null;

  const place = (el: HTMLElement) => setSpot(spotFor(el.getBoundingClientRect()));

  return (
    <>
      <button
        type="button"
        aria-label={`${label} meu segredo. Segure para abrir.`}
        {...bind}
        onPointerDown={(event) => {
          place(event.currentTarget);
          bind.onPointerDown(event);
        }}
        onKeyDown={(event) => {
          place(event.currentTarget);
          bind.onKeyDown(event);
        }}
        onClick={(event) => {
          place(event.currentTarget);
          bind.onClick(event);
        }}
        data-open={open || undefined}
        className={cn(
          styles.hold,
          "relative grid h-16 w-24 shrink-0 cursor-pointer justify-items-center rounded-felt bg-backstage-high/90 transition-transform duration-150 data-open:scale-94",
          className,
        )}
      >
        <span aria-hidden className="relative mt-1 h-8 w-17 overflow-hidden">
          <span className={cn("absolute inset-x-0 -top-7 h-17 bg-[url(/art/props/envelope-fechado.webp)] bg-contain", open && "opacity-0")} />
          <span className={cn("absolute inset-x-0 -top-7 h-17 bg-[url(/art/props/envelope-aberto.webp)] bg-contain", !open && "opacity-0")} />
        </span>
        <span className="text-base font-semibold leading-none">{label}</span>
      </button>
      <span role="status" className="sr-only">
        {open ? sayCard(copy) : ""}
      </span>
      {createPortal(
        <AnimatePresence>
          {open && spot ? (
            <m.div
              key="card"
              initial={{ opacity: 0, scale: 0.4, y: 24, rotate: -7 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: -1 }}
              exit={{ opacity: 0, scale: 0.5, y: 24, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 460, damping: 27 }}
              className="z-front pointer-events-none fixed"
              style={{ left: spot.left, top: spot.top, width: spot.width, height: spot.height, transformOrigin: spot.origin }}
            >
              <SecretCard copy={copy} className="pb-3!" />
            </m.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
