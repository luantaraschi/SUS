"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RoundView } from "../../../../convex/game/types";
import { useRound } from "@/game/GameProvider";
import { OrdersBoard, OrdersSheet } from "@/game/orders/OrdersBoard";
import { cn } from "@/lib/cn";
import { IconButton } from "@/ui";
import { PeekSecret } from "../opening/PeekSecret";
import { CallVote } from "./CallVote";

const PROMPTS = [
  "Quem fez um segundo depois?",
  "Quem espiou a mão do vizinho?",
  "Quem mudou no meio do caminho?",
  "Quem riu antes da hora?",
  "Quem fez um gesto que não combina?",
];

/** Lying down, or on a low laptop: the question on one side, the orders on the other. */
const BESIDE = "short:flex-row short:gap-5 lg:[@media(max-height:46rem)]:flex-row lg:[@media(max-height:46rem)]:gap-8";

/** The debate of "Três, dois, um!": the orders in sight, the gestures in everybody's head. */
export function OrdersTalk({ orders }: { orders: NonNullable<RoundView["orders"]> }) {
  const { round } = useRound();
  const scroller = useRef<HTMLDivElement>(null);
  const [isCut, setIsCut] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setIsCut(el.scrollHeight > el.clientHeight + 8));
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-3 px-3 pb-2 short:gap-1 sm:px-6 lg:px-16 lg:[@media(max-height:46rem)]:px-4">
      <div className={cn("flex min-h-0 flex-1 flex-col items-center justify-center gap-3", BESIDE)}>
        {/* On the smallest phones the orders need the room more. */}
        <p className="display display-shadow shrink-0 text-balance text-center text-[clamp(1.75rem,9vw,2.5rem)] leading-none max-sm:[@media(max-height:39rem)]:hidden sm:text-6xl short:w-[30%] short:text-3xl lg:[@media(max-height:46rem)]:w-[32%] lg:[@media(max-height:46rem)]:text-5xl">
          {PROMPTS[round.number % PROMPTS.length]}
        </p>
        <div className="paper relative flex max-h-full min-h-0 w-full max-w-3xl flex-col">
          <div
            ref={scroller}
            className={cn(
              "no-scrollbar min-h-0 overflow-y-auto overscroll-contain px-3.5 py-1.5 sm:px-6 sm:py-3 short:py-1",
              isCut && "mask-[linear-gradient(#000_calc(100%-2.5rem),transparent)] pb-10",
            )}
          >
            <OrdersBoard orders={orders} />
          </div>
          {isCut ? (
            <IconButton label="Abrir todas as ordens" onClick={() => setOpen(true)} className="absolute -bottom-2 right-2 bg-velvet hover:bg-velvet">
              <Maximize2 className="size-5" strokeWidth={3} />
            </IconButton>
          ) : null}
        </div>
      </div>
      <div className="mx-auto w-full max-w-xl shrink-0">
        <CallVote>
          <PeekSecret />
        </CallVote>
      </div>
      <OrdersSheet orders={orders} open={open} onOpenChange={setOpen} />
    </div>
  );
}
