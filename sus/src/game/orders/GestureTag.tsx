"use client";

import * as m from "motion/react-m";
import { FACES } from "../../../convex/game/orders";
import type { Gesture } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { useRound } from "../GameProvider";
import css from "./count.module.css";
import { FaceMask } from "./FaceMask";
import { KindArt } from "./KindArt";

/** What a puppet did at "já!", on a slip of paper held over its head. */
export function GestureTag({ gesture: { targetId, face, fingers } }: { gesture: Gesture }) {
  const { nameOf } = useRound();
  return (
    <m.span
      aria-hidden
      initial={{ scale: 0, rotate: -24 }}
      animate={{ scale: 1, rotate: -2 }}
      transition={{ type: "spring", stiffness: 460, damping: 17, delay: 0.08 }}
      className={css.tag}
    >
      {targetId ? (
        <>
          <KindArt kind="point" className={css.icon} />
          <span className={css.caption}>{nameOf(targetId)}</span>
        </>
      ) : face ? (
        <>
          <FaceMask face={face} className={css.icon} />
          <span className={cn(css.caption, css.words)}>{FACES[face]}</span>
        </>
      ) : (
        <>
          <KindArt kind="fingers" className={css.icon} />
          <span className={css.number}>{fingers}</span>
        </>
      )}
    </m.span>
  );
}
