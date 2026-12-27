import { cn } from "@/lib/cn";

/** Lives as stage bulbs: lit while they last. */
export function Bulbs({ left, total, className }: { left: number; total: number; className?: string }) {
  return (
    <span role="img" aria-label={left === 0 ? "sem vidas" : left === 1 ? "1 vida" : `${left} vidas`} className={cn("inline-flex gap-1", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn("size-[0.8em] rounded-full", index < left ? "bg-tungsten shadow-[0_0_0.5em_var(--color-tungsten)]" : "bg-backstage-high")}
        />
      ))}
    </span>
  );
}
