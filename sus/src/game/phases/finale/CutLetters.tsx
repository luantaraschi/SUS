"use client";

import * as m from "motion/react-m";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

const SHEETS = ["bg-paper text-ink", "bg-tungsten text-ink", "bg-tomato text-ink", "bg-paper text-tomato-deep"];

/** Letters shrink in four steps so that 40 of them still fit a small phone. */
function sizeFor(length: number) {
  if (length <= 9) return "clamp(2.6rem, 11vw, 4.8rem)";
  if (length <= 18) return "clamp(2rem, 8.4vw, 3.9rem)";
  if (length <= 28) return "clamp(1.6rem, 6.6vw, 3.1rem)";
  return "clamp(1.35rem, 5.4vw, 2.6rem)";
}

/**
 * A note glued together from cut-out letters, one sheet of paper per letter.
 * Words never break unless one is wider than the screen. `caret` is the index
 * the marker waits at, or null when nobody is writing.
 */
export function CutLetters({
  text,
  caret = null,
  size,
  className,
}: {
  text: string;
  caret?: number | null;
  /** CSS length of a letter, when the note is not as wide as the screen. */
  size?: string;
  className?: string;
}) {
  const letters = Array.from(text);
  const words: { start: number; letters: string[] }[] = [];
  letters.forEach((letter, index) => {
    if (letter === " ") return;
    const last = words[words.length - 1];
    if (last && last.start + last.letters.length === index) last.letters.push(letter);
    else words.push({ start: index, letters: [letter] });
  });
  // Trailing spaces, or an empty note: the marker needs somewhere to stand.
  const home = words.findIndex((word) => caret !== null && caret >= word.start && caret <= word.start + word.letters.length);
  const marker = caret === null ? null : <Marker key="marker" />;

  return (
    <div
      aria-hidden
      style={{ fontSize: size ?? sizeFor(letters.length) } as CSSProperties}
      className={cn("display flex flex-wrap items-center justify-center gap-x-[0.42em] gap-y-[0.22em]", className)}
    >
      {words.map((word, at) => (
        <span key={word.start} className="flex flex-wrap items-center justify-center gap-y-[0.1em]">
          {word.letters.map((letter, index) => {
            const place = word.start + index;
            const mix = (place * 7 + letter.codePointAt(0)!) % 11;
            return (
              <span key={`${place}-${letter}`} className="flex items-center">
                {at === home && caret === place ? marker : null}
                <m.span
                  initial={{ y: "-70%", scale: 1.7, rotate: mix * 4 - 20 }}
                  animate={{ y: `${(mix % 3) * 4 - 4}%`, scale: 1, rotate: (mix % 7) - 3 }}
                  transition={{ type: "spring", stiffness: 620, damping: 24 }}
                  className={cn(
                    "grid h-[1.16em] min-w-[0.72em] place-items-center px-[0.12em] uppercase leading-none",
                    "shadow-[0_0.06em_0_rgb(26_15_18/0.35),0_0.16em_0.3em_rgb(10_4_6/0.5)]",
                    SHEETS[mix % SHEETS.length],
                  )}
                  style={{ borderRadius: `${(mix % 3) + 1}px` }}
                >
                  {letter}
                </m.span>
              </span>
            );
          })}
          {at === home && caret === word.start + word.letters.length ? marker : null}
        </span>
      ))}
      {home < 0 ? marker : null}
    </div>
  );
}

/** Glides to wherever the next letter will land. */
function Marker() {
  return (
    <m.span
      layoutId="guess-marker"
      transition={{ type: "spring", stiffness: 700, damping: 42 }}
      className="mx-[0.06em] block h-[1.1em] w-[0.12em]"
    >
      <span className="animate-lamp block h-full w-full rounded-full bg-sus" />
    </m.span>
  );
}
