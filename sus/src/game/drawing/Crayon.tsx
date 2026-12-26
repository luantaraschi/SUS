import type { ComponentProps, CSSProperties, Ref } from "react";
import { INK, type Point } from "../../../convex/game/ink";
import { cn } from "@/lib/cn";
import styles from "./drawing.module.css";

/** A wax crayon lying down, tip to the left. */
export function CrayonShape({ color, className, ...props }: ComponentProps<"svg"> & { color: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 44" className={className} style={{ color } as CSSProperties} {...props}>
      <path d="M3 25Q0 22 3 19L38 5V39Z" fill="currentColor" />
      <path d="M3 19L38 5V14L6 21Z" fill="#fff" opacity="0.28" />
      <rect x="36" y="3" width="202" height="38" rx="5" fill="currentColor" />
      <rect x="54" y="2" width="166" height="40" rx="2" fill="currentColor" />
      <rect x="54" y="2" width="166" height="40" rx="2" fill="#fff0d6" opacity="0.2" />
      <path d="M64 2h7v40h-7zM203 2h7v40h-7z" fill="#1a0f12" opacity="0.62" />
      <path d="M82 27q9-14 18 0t18 0 18 0 18 0 18 0 18 0" fill="none" stroke="#1a0f12" strokeWidth="5" strokeLinecap="round" opacity="0.5" />
      <rect x="36" y="7" width="202" height="6" rx="3" fill="#fff" opacity="0.3" />
      <rect x="36" y="32" width="202" height="9" rx="4" fill="#1a0f12" opacity="0.22" />
    </svg>
  );
}

/** Where a crayon nobody has put to paper yet waits, over the corner of the sheet. */
export const REST: Point = [INK.grid * 0.8, INK.grid * 0.93];

export type Grip = "rest" | "down" | "up" | "dry";

const place = ([x, y]: Point) => `translate3d(${(x / INK.grid) * 100}%, ${(y / INK.grid) * 100}%, 0)`;

/** Moves a <CrayonInHand> without asking React. */
export function hold(crayon: HTMLElement | null, at: Point, grip: Grip) {
  if (!crayon) return;
  crayon.style.transform = place(at);
  if (crayon.dataset.grip !== grip) crayon.dataset.grip = grip;
}

/** The crayon on the paper. It covers the sheet, so that percentages are places on it. */
export function CrayonInHand({ ref, color }: { ref: Ref<HTMLDivElement>; color: string }) {
  return (
    <div
      ref={ref}
      aria-hidden
      data-grip="rest"
      className={cn("pointer-events-none absolute inset-0 will-change-transform", styles.hand)}
      style={{ transform: place(REST) }}
    >
      <div className={styles.grip}>
        <CrayonShape color={color} className="block w-full" />
      </div>
    </div>
  );
}
