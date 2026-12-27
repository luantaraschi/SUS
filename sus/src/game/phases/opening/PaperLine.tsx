"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import styles from "./opening.module.css";

/** `sus`: in green, for when it is already known whose it was. */
export type Slip = { id: string; body: ReactNode; quiet?: boolean; sus?: boolean };

const TILT = [-2.2, 1.4, -0.8, 2, -1.5];

/**
 * A cord across the stage with slips pegged to it. The newest one swings in at
 * the end and the line follows it. With `wall`, large screens pin the slips on
 * the backdrop instead, wrapping.
 */
export function PaperLine({
  slips,
  label,
  empty,
  wall = false,
  className,
}: {
  slips: Slip[];
  label: string;
  empty: string;
  wall?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const seen = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const isCalm = !seen.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    seen.current = true;
    el.scrollTo({ left: el.scrollWidth, top: el.scrollHeight, behavior: isCalm ? "auto" : "smooth" });
  }, [slips.length]);

  return (
    <div className={cn("relative w-full", className)}>
      <div aria-hidden className={cn("absolute inset-x-0 top-2.5 h-1", styles.cord, wall && "lg:hidden")} />
      {slips.length === 0 ? (
        <p className={cn("pt-6 text-center text-base text-sand", wall && "lg:pt-16")}>{empty}</p>
      ) : (
        <ul
          ref={ref}
          aria-label={label}
          tabIndex={0}
          className={cn(
            "no-scrollbar flex h-full gap-2.5 overflow-x-auto overscroll-x-contain pb-3 px-4 pt-1 [&>:first-child]:ml-auto [&>:last-child]:mr-auto",
            wall &&
              "lg:flex-wrap lg:content-start lg:justify-center lg:gap-x-4 lg:gap-y-5 lg:overflow-y-auto lg:overflow-x-hidden lg:pt-7 lg:[mask-image:linear-gradient(transparent,black_1.6rem)] lg:[&>:first-child]:ml-0 lg:[&>:last-child]:mr-0",
          )}
        >
          <AnimatePresence initial={false}>
            {slips.map((slip, index) => (
              <m.li
                key={slip.id}
                initial={{ rotate: 24, y: -34, opacity: 0 }}
                animate={{ rotate: TILT[index % TILT.length], y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 210, damping: 9, opacity: { duration: 0.15 } }}
                className="relative shrink-0 origin-top pt-3"
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-1/2 top-0 z-1 h-5.5 w-2 -translate-x-1/2 rounded-[0.15rem] bg-tungsten-deep shadow-[inset_-0.1rem_0_0_rgb(26_15_18/0.35),0_0.1rem_0.2rem_rgb(10_4_6/0.5)]",
                    wall && "lg:top-1 lg:size-3.5 lg:rounded-full lg:bg-tomato",
                  )}
                />
                <div className={cn("paper max-w-80 px-3 pb-1.5 pt-2.5 text-center sm:px-4 sm:pb-2 sm:pt-3", slip.quiet && "opacity-75", slip.sus && "bg-sus bg-none")}>
                  {slip.body}
                </div>
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
