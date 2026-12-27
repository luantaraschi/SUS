"use client";

import * as m from "motion/react-m";
import { useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { prefersCalm } from "../phases/table/fx";
import { Needle, shiftTo } from "./Ruler";
import styles from "./ruler.module.css";
import { REST, type Leg } from "./sweep";

/**
 * The needle looking for the number, on the clock of the whole table. Whoever
 * reloads halfway joins it where it is. With reduced motion it waits in the
 * middle and is simply there when it lands.
 */
export function SweepNeedle({ legs, startedAt }: { legs: readonly Leg[]; startedAt: number }) {
  const step = useTimeline(startedAt, legs.map(({ at }) => at));
  const isLast = step === legs.length;
  const leg = prefersCalm() && !isLast ? undefined : legs[step - 1];
  // Stuck on the wrong place, it shakes before giving in.
  const isTorn = step === legs.length - 1;
  return (
    <m.div
      initial={false}
      // The tile of the number comes out of the wood, so there it stands a little higher.
      animate={{ x: shiftTo(leg?.to ?? REST), y: isLast ? "-14%" : "0%" }}
      transition={{ type: "tween", duration: (leg?.ms ?? 0) / 1000, ease: isLast ? [0.6, 0, 0.9, 0.6] : [0.45, 0, 0.3, 1] }}
      className={styles.track}
    >
      <span className={cn("block h-full origin-bottom", isTorn && styles.torn)}>
        <Needle tone="truth" />
      </span>
    </m.div>
  );
}
