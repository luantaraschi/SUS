import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const LAMPS = 11;

/** A painted board with lamps, hung in front of the stage. For big moments only. */
export function Sign({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("felt felt-velvet px-10 py-9 text-center [--stitch:transparent]", className)}>
      {(["top-1.5", "bottom-1.5"] as const).map((edge, row) => (
        <span key={edge} aria-hidden className={cn("absolute inset-x-5 flex justify-between", edge)}>
          {Array.from({ length: LAMPS }, (_, index) => (
            <span
              key={index}
              className="animate-lamp size-2.5 rounded-full bg-tungsten shadow-[0_0_0.7rem_0.1rem_rgb(255_183_50/0.7)]"
              style={{ animationDelay: `${((index + row) % 3) * -0.8}s` }}
            />
          ))}
        </span>
      ))}
      {children}
    </div>
  );
}
