"use client";

import * as m from "motion/react-m";
import type { RoundView } from "../../../../convex/game/types";
import { OrdersBoard } from "@/game/orders/OrdersBoard";

/** What the table knew and the SUS did not, all of it on one sheet. */
export function OrdersRecap({ orders, isShown }: { orders: NonNullable<RoundView["orders"]>; isShown: boolean }) {
  // Everybody left before the first countdown: there is nothing to tell.
  if (orders.told.length === 0) return null;
  return (
    <m.div
      initial={false}
      animate={isShown ? { opacity: 1, y: 0, rotate: 0.6 } : { opacity: 0, y: -46, rotate: 5 }}
      transition={{ type: "spring", stiffness: 260, damping: 22 }}
      aria-hidden={!isShown}
      className="paper w-[min(100%,34rem)] px-4 pb-2 pt-3 sm:px-6 short:pb-1 short:pt-1.5"
    >
      <p className="text-center text-lg font-medium leading-tight">O SUS fez tudo sem ler nada disto:</p>
      <OrdersBoard orders={orders} compact />
    </m.div>
  );
}
