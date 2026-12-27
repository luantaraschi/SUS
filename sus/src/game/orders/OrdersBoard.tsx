"use client";

import type { CSSProperties } from "react";
import type { RoundView } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Sheet } from "@/ui";
import { useRound } from "../GameProvider";
import { sayGesture } from "./gestures";
import { KindArt } from "./KindArt";

type Orders = NonNullable<RoundView["orders"]>;

/**
 * The orders already read out, with what the puppets did under each one. What
 * people did stays in the room: the app never saw it.
 */
export function OrdersBoard({ orders, compact = false, className }: { orders: Orders; /** Only what was asked. */ compact?: boolean; className?: string }) {
  const { nameOf } = useRound();
  return (
    <ol className={cn("divide-y-2 divide-dotted divide-paper-deep text-left", className)}>
      {orders.told.map(({ kind, text }, index) => {
        const done = compact ? [] : orders.gestures.filter((gesture) => gesture.lap === index + 1);
        return (
          <li
            key={index}
            style={{ "--wait": `${120 + index * 110}ms` } as CSSProperties}
            className={cn(
              "flex items-start gap-3 py-2 transition-[opacity,translate] delay-(--wait) duration-500 ease-stage starting:translate-y-3 starting:opacity-0 motion-reduce:transition-none",
              compact ? "py-1.5 short:py-0.5 lg:[@media(max-height:46rem)]:py-1" : "sm:gap-4 sm:py-3 lg:[@media(max-height:46rem)]:py-2",
            )}
          >
            <KindArt kind={kind} className={cn("shrink-0", compact ? "w-8 short:w-6 lg:[@media(max-height:46rem)]:w-6" : "w-11 sm:w-16 short:w-10 lg:[@media(max-height:46rem)]:w-12")} />
            <div className="min-w-0 flex-1 self-center">
              <p className={cn("text-balance font-bold wrap-anywhere", compact ? "text-base/tight sm:text-lg/tight short:text-sm/tight" : "text-lg/tight sm:text-2xl/tight short:text-base/tight lg:[@media(max-height:46rem)]:text-xl/tight")}>{text}</p>
              {done.length > 0 ? (
                <ul className="mt-1 flex flex-wrap gap-x-3 text-base leading-snug text-ink/80">
                  {done.map((gesture) => (
                    <li key={gesture.playerId} className="min-w-0 wrap-anywhere">
                      <b className="font-bold text-velvet">{nameOf(gesture.playerId)}</b> {sayGesture(gesture, nameOf)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The same list over any screen, for whoever forgot what was asked. */
export function OrdersSheet({ orders, open, onOpenChange }: { orders: Orders; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="As ordens da rodada" description="Quem fez o quê fica na memória da mesa." wide>
      <div className="paper px-4 py-2 sm:px-6">
        <OrdersBoard orders={orders} />
      </div>
    </Sheet>
  );
}
