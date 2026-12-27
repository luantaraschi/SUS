import type { RoleId } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { roleOf } from "./roles";

/** What somebody is, for whoever may know. Killers go green only once the city is over. */
export function RoleChip({ role, isOver = false, className }: { role: RoleId; isOver?: boolean; className?: string }) {
  const isKiller = role === "impostor";
  return (
    <span
      data-role-chip
      className={cn(
        "max-w-full truncate rounded-full px-1.5 py-0.5 text-[0.75rem] font-bold leading-tight text-ink shadow-[0_0.15rem_0.35rem_rgb(10_4_6/0.45)] sm:px-2 sm:text-sm",
        isKiller ? (isOver ? "bg-sus" : "bg-tomato") : role === "angel" ? "bg-tungsten" : role === "detective" ? "bg-mint" : "bg-paper",
        className,
      )}
    >
      {roleOf(role).name}
    </span>
  );
}
