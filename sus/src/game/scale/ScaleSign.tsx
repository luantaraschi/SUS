import type { ReactNode } from "react";
import type { Scale } from "../../../convex/game/scale";
import { cn } from "@/lib/cn";
import { Ruler } from "./Ruler";

/** "Comida, de horrível a perfeita", for whoever listens instead of looking. */
export const sayScale = ({ topic, low, high }: Scale) => `${topic}: 0 é ${low}, 10 é ${high}`;

/** What each end of the ruler stands for, under its own end. `middle` sits between them. */
export function Poles({ scale, middle, className }: { scale: Scale; middle?: ReactNode; className?: string }) {
  return (
    <span className={cn("flex items-start justify-between gap-x-3 leading-[1.1]", middle && "lg:grid lg:grid-cols-[1fr_auto_1fr]", className)}>
      <span className="text-left wrap-anywhere">{scale.low}</span>
      {middle}
      <span className="text-right wrap-anywhere">{scale.high}</span>
    </span>
  );
}

/**
 * The scale of the round, up where the whole table can point at it. It is the
 * same for every role, on every phone: no secret ever goes through here.
 */
export function ScaleSign({ scale, slim = false, className }: { scale: Scale; slim?: boolean; className?: string }) {
  return (
    <div
      role="img"
      aria-label={sayScale(scale)}
      className={cn(
        "felt felt-velvet w-full text-paper [--radius-felt:0.8rem] [container-type:inline-size] short:px-4 short:pb-2 short:pt-1.5 short:[--ruler-h:2.2rem]",
        slim ? "px-3.5 pb-2 pt-2 sm:px-5 sm:pb-3 sm:pt-2.5" : "px-4 pb-3 pt-2.5 sm:px-7 sm:pb-5 sm:pt-4",
        className,
      )}
    >
      <p
        className={cn(
          "display display-shadow text-center text-balance wrap-anywhere",
          slim ? "mb-1 text-[1.35rem] sm:text-3xl short:text-xl" : "mb-1.5 text-3xl sm:mb-2.5 sm:text-5xl short:text-2xl",
          scale.topic.length > 26 && (slim ? "text-lg sm:text-2xl short:text-base" : "text-2xl sm:text-4xl"),
        )}
      >
        {scale.topic}
      </p>
      <Ruler />
      <Poles scale={scale} className={cn("font-semibold", slim ? "mt-1.5 text-base sm:text-lg short:text-sm" : "mt-2 text-base sm:text-xl")} />
    </div>
  );
}
