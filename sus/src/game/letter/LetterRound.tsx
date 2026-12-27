"use client";

import { useRef } from "react";
import { LETTER_LANDS_MS, LETTER_SPIN_MS } from "../../../convex/game/letter";
import { useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { useRound } from "../GameProvider";
import { useKeyboardRoom } from "../phases/table/useKeyboardRoom";
import { DuelBill } from "./DuelBill";
import css from "./letter.module.css";
import { LetterReel } from "./LetterReel";
import { isLongTheme, LetterSheet, LetterWatch } from "./LetterSheet";
import { sayPrompt, type Prompt } from "./PromptSign";

/** As in `.spin[data-over]`. */
const REEL_FADE_MS = 300;

/** The reel draws the letter for the whole table, and then whoever is in it writes. */
export function LetterRound({ prompt }: { prompt: Prompt }) {
  const { round, me } = useRound();
  const step = useTimeline(round.phaseStartedAt, [LETTER_LANDS_MS, LETTER_SPIN_MS, LETTER_SPIN_MS + REEL_FADE_MS]);
  const isOver = step > 1;
  const room = useRef<HTMLDivElement>(null);
  useKeyboardRoom(room);
  const layoutId = `letter-${round.phaseSeq}`;
  const Act = round.gate.eligibleIds.includes(me.id) ? LetterSheet : LetterWatch;

  return (
    <div ref={room} className={css.room}>
      <div className={cn(css.frame, round.duel && css.isDuel)}>
        {round.duel ? <DuelBill /> : null}
        <p aria-live="polite" className="sr-only">
          {step === 0 ? `Sorteando a letra. O tema é: ${prompt.theme}.` : `${sayPrompt(prompt)}.`}
        </p>
        <div className={css.act}>
          {step < 3 ? (
            // Stays a moment longer to fade behind the sheet, without the letter, which is already on its way there.
            <div aria-hidden={isOver || undefined} data-over={isOver || undefined} className={css.spin}>
              <h2 data-long={isLongTheme(prompt.theme)} className={cn("display display-shadow text-balance wrap-anywhere", css.theme)}>
                {prompt.theme}
              </h2>
              <LetterReel letter={prompt.letter} hasLanded={step === 1} layoutId={layoutId} />
            </div>
          ) : null}
          {isOver ? <Act prompt={prompt} layoutId={layoutId} /> : null}
        </div>
      </div>
    </div>
  );
}
