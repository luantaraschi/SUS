import type { RoleId } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { roleOf } from "./roles";

/**
 * What somebody is, for whoever may know. Killers go green only once the city is
 * over. `isTight` is for twelve heads on a small phone: the word still fits whole.
 */
export function RoleChip({ role, isOver = false, isTight = false, className }: { role: RoleId; isOver?: boolean; isTight?: boolean; className?: string }) {
  const isKiller = role === "impostor";
  return (
    <span
      data-role-chip
      className={cn(
        "max-w-full truncate rounded-full px-1.5 py-0.5 text-[0.75rem] font-bold leading-tight text-ink shadow-[0_0.15rem_0.35rem_rgb(10_4_6/0.45)] sm:px-2 sm:text-sm",
        isKiller ? (isOver ? "bg-sus" : "bg-tomato") : role === "angel" ? "bg-tungsten" : role === "detective" ? "bg-mint" : "bg-paper",
        isTight && "max-w-none shrink-0 px-1 text-[0.6875rem] tracking-tight sm:px-1 sm:text-[0.6875rem]",
        className,
      )}
    >
      {roleOf(role).name}
    </span>
  );
}
