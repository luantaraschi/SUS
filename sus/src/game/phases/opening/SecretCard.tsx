import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import styles from "./opening.module.css";
import type { SecretCopy } from "./secret";

/** Share of the card width one character may take, so any word fills it well. */
function wordScale(text: string) {
  const longest = Math.max(...text.split(/\s+/).map((part) => part.length));
  return Math.min(0.24, 1.9 / longest, 3.1 / text.length);
}

/**
 * Ink on paper, same size and same three lines for everybody. Decorative for
 * screen readers: whoever shows it also fills a live region.
 */
export function SecretCard({ copy, className }: { copy: SecretCopy; className?: string }) {
  const isLong = copy.text.length > 90;
  // Two lines of big letters already fill the card of a phone lying down.
  const isFull = isLong || (!copy.isQuestion && copy.text.length > 12 && copy.text.includes(" "));
  return (
    <div aria-hidden className={cn("paper", styles.card, className)}>
      <span
        className={cn(
          "max-w-full shrink-0 truncate rounded-[0.2rem] px-2.5 py-0.5 font-bold leading-tight",
          styles.lead,
          copy.isSus ? "bg-sus" : "bg-paper-deep/60",
        )}
      >
        {copy.lead}
      </span>
      {copy.isQuestion ? (
        <p className={cn("text-balance font-bold", isLong ? styles.questionLong : styles.question)}>{copy.text}</p>
      ) : (
        <p className={cn("display text-balance", styles.word)} style={{ "--k": wordScale(copy.text) } as CSSProperties}>
          {copy.text}
        </p>
      )}
      <span className={cn("shrink-0 text-balance font-medium leading-tight", styles.foot, isFull && styles.footLong)}>
        {copy.foot}
      </span>
    </div>
  );
}
