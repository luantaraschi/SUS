"use client";

import * as m from "motion/react-m";
import type { CSSProperties, ReactNode } from "react";
import { TOP } from "../../../convex/game/scale";
import { cn } from "@/lib/cn";
import styles from "./ruler.module.css";

export const STEPS = Array.from({ length: TOP + 1 }, (_, step) => step);

/** How far from the middle a step is, in % of the ruler. For layers as wide as the ruler itself. */
export const shiftTo = (step: number) => `${(((step - TOP / 2) / (TOP + 1)) * 100).toFixed(3)}%`;

/**
 * A wooden ruler from 0 to 10, as wide as its box. Bare, it is what the whole
 * table sees and says nothing about anybody. `mark` and `stretch` are secrets:
 * only a private card, or a screen where all is told, may pass them.
 * Decorative for screen readers, so whoever shows it says it in words.
 */
export function Ruler({
  mark = null,
  stretch = null,
  trail,
  above,
  below,
  className,
}: {
  /** The number, on a tile that stands out of the wood. */
  mark?: number | null;
  /** The part of the ruler the impostor was told about. */
  stretch?: { from: number; to: number } | null;
  /** Numbers the impostor already tried in the last chance. */
  trail?: ReadonlySet<number>;
  /** Needles that run along the top edge. Their row is only there when something uses it. */
  above?: ReactNode;
  /** The same under the bottom edge. */
  below?: ReactNode;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn(styles.ruler, className)}>
      {above ? <div className={styles.above}>{above}</div> : null}
      <div className={styles.wood}>
        {stretch ? (
          <span
            className={styles.stretch}
            style={{ left: `${(stretch.from / (TOP + 1)) * 100}%`, width: `${((stretch.to - stretch.from + 1) / (TOP + 1)) * 100}%` }}
          />
        ) : null}
        {STEPS.map((step) => (
          <span
            key={step}
            data-off={(stretch && (step < stretch.from || step > stretch.to)) || undefined}
            className={cn("display", styles.step)}
            style={{ "--paint": `var(--paint-${step})` } as CSSProperties}
          >
            {step === mark ? (
              <m.span
                initial={{ scale: 0.6 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 15 }}
                className={styles.mark}
              >
                {step}
              </m.span>
            ) : (
              step
            )}
            {trail?.has(step) ? <span className={styles.print} /> : null}
          </span>
        ))}
      </div>
      {below ? <div className={styles.below}>{below}</div> : null}
    </div>
  );
}

/** A felt pointer on the edge of the ruler: green in the hand of the impostor, red for the truth. */
export function Needle({ tone, up = false, sign = null }: { tone: "truth" | "sus"; up?: boolean; sign?: "right" | "wrong" | null }) {
  return (
    <svg viewBox="0 0 40 46" className={cn("block h-full", up && "rotate-180", tone === "sus" ? "text-sus" : "text-tomato")}>
      <path d="M20 45 C17 37 4 30 4 17 a16 15 0 0 1 32 0 C36 30 23 37 20 45Z" fill="rgb(10 4 6 / 0.55)" transform="translate(0 1)" />
      <path d="M20 43 C17 35 4 29 4 17 a16 15 0 0 1 32 0 C36 29 23 35 20 43Z" fill="currentColor" />
      <path
        d="M20 37 C17 31 8 26 8 17 a12 11.4 0 0 1 24 0 C32 26 23 31 20 37Z"
        fill="none"
        stroke={tone === "sus" ? "var(--color-sus-deep)" : "var(--color-blush)"}
        strokeWidth="1.6"
        strokeDasharray="3.2 2.6"
        strokeLinecap="round"
      />
      {sign ? (
        <path
          d={sign === "right" ? "M13.5 17.5 18 22 26.5 12.5" : "M14.5 11.5 25.5 22.5 M25.5 11.5 14.5 22.5"}
          transform={up ? "rotate(180 20 17)" : undefined}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <circle cx="20" cy="17" r="4.6" fill="var(--color-ink)" />
          <circle cx="18.6" cy="15.6" r="1.5" fill="var(--color-paper)" opacity="0.75" />
        </>
      )}
    </svg>
  );
}
