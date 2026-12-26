import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import styles from "./opening.module.css";

/**
 * One envelope built from two photos cut into five layers: raised flap, body,
 * card, front pocket and the sealed flap. CSS plays the whole thing off
 * `data-open`, so it can be interrupted at any point.
 */
export function Envelope({
  open,
  invite,
  question,
  children,
}: {
  open: boolean;
  /** Lifts the flap a little now and then, until somebody looks inside. */
  invite?: boolean;
  /** Long text ahead: small screens give it more card. */
  question?: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden
      data-open={open || undefined}
      data-invite={(invite && !open) || undefined}
      data-question={question || undefined}
      className={styles.envelope}
    >
      <span className={styles.body}>
        <span className={cn(styles.art, styles.flapUp)} />
        <span className={cn(styles.art, styles.back)} />
      </span>
      <span className={styles.slot}>
        <span className={styles.slide}>{children}</span>
      </span>
      <span className={styles.body}>
        <span className={cn(styles.art, styles.pocket)} />
        <span className={cn(styles.art, styles.flapDown)} />
      </span>
    </span>
  );
}
