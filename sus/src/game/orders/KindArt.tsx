import type { OrderKind } from "../../../convex/game/orders";
import { cn } from "@/lib/cn";
import { KINDS } from "./gestures";

/** The felt prop of a kind of gesture. Always next to words that say the same. */
export function KindArt({ kind, className }: { kind: OrderKind; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
    <img src={KINDS[kind].art} alt="" width={384} height={384} draggable={false} className={cn("aspect-square select-none object-contain", className)} />
  );
}
