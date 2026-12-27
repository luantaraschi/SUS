"use client";

import * as m from "motion/react-m";
import { useEffect, useState, type ReactNode, type Ref } from "react";
import { lettersOf, pickProblem } from "../../../convex/game/letter";
import { LIMITS } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button } from "@/ui";
import { useRound } from "../GameProvider";
import { Delivered, Missing, Stamp, useAnswerSheet } from "../phases/answering/sheet";
import { play } from "../phases/table/fx";
import css from "./letter.module.css";
import { LetterTile, type TileState } from "./LetterTile";
import type { Prompt } from "./PromptSign";

export const isLongTheme = (theme: string) => theme.length > 34 || undefined;

/** Comes in once the letter is on its way. */
const LATE = "transition-opacity delay-100 duration-300 starting:opacity-0";

/** The letter pinned on the sheet, with the theme beside it. */
function Card({ ref, prompt, state, layoutId, children }: { ref?: Ref<HTMLDivElement>; prompt: Prompt; state?: TileState; layoutId: string; children?: ReactNode }) {
  return (
    <div ref={ref} className={cn("origin-bottom", css.card)}>
      {/* Outside the paper: it flies in from the reel while the paper drops. */}
      <m.span layoutId={layoutId} transition={{ type: "spring", stiffness: 190, damping: 24 }} className={css.cardTile} aria-hidden>
        <LetterTile letter={prompt.letter} state={state} />
      </m.span>
      <div
        className={cn(
          "paper -rotate-[0.6deg] transition-[transform,opacity] duration-500 ease-stage starting:translate-y-10 starting:opacity-0 motion-reduce:starting:translate-y-0",
          css.cardBody,
        )}
      >
        <h2 data-long={isLongTheme(prompt.theme)} className={cn("display text-left wrap-anywhere", css.cardTheme)}>
          {prompt.theme}
        </h2>
        {children}
      </div>
    </div>
  );
}

/**
 * What the lamp says while somebody writes. "O" may still become "O Pagador",
 * so a first word only turns it off when nothing after it could help.
 */
function stateOf(text: string, letter: string): TileState {
  if (lettersOf(text).length === 0) return "idle";
  if (lettersOf(text).includes(letter)) return "on";
  return lettersOf(`${text} ${letter}`).includes(letter) ? "idle" : "off";
}

/** One line to write on, and the lamp of the letter to say if it fits. */
export function LetterSheet({ prompt, layoutId }: { prompt: Prompt; layoutId: string }) {
  const { round, my, me } = useRound();
  const { letter, theme } = prompt;
  const { draft, text, write, editing, edit, stamped, sending, deliver, sheet, stamp, field } = useAnswerSheet<HTMLInputElement>(
    (written) => pickProblem(written, letter) === null,
  );
  /** Tried to hand it in like this, and was told no. */
  const [refused, setRefused] = useState<string | null>(null);
  const state = stateOf(text, letter);
  // Doubled, a lone wrong letter is told about the letter and not about being short.
  const problem = state === "off" ? pickProblem(text.length < 3 ? text + text : text, letter) : refused === text ? pickProblem(text, letter) : null;
  const isLastLife = round.lives?.some((life) => life.playerId === me.id && life.left === 1);

  useEffect(() => {
    // The reel leaves time to chat: whoever is typing there keeps the keyboard.
    if (editing && !document.activeElement?.matches("input, textarea")) field.current?.focus({ preventScroll: true });
  }, [editing, field]);

  function submit() {
    if (!text || !pickProblem(text, letter)) return void deliver();
    setRefused(text);
    playSfx("error");
    buzz([30, 40, 30]);
    field.current?.focus({ preventScroll: true });
    void play(
      sheet.current,
      [0, -10, 9, -6, 4, 0].map((x) => ({ transform: `translate3d(${x}px, 0, 0)` })),
      { duration: 380, easing: "ease-out" },
    );
  }

  return (
    <form
      className={cn(css.writer, css.form)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Card ref={sheet} prompt={prompt} state={state} layoutId={layoutId}>
        <div className={css.line}>
          <input
            ref={field}
            name="answer"
            aria-label={`${theme}, com a letra ${letter}`}
            aria-invalid={problem ? true : undefined}
            aria-describedby="letter-note"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder={`Começa com ${letter}`}
            maxLength={LIMITS.pickLength}
            value={draft}
            readOnly={!editing}
            data-length={draft.length > 30 ? "longest" : draft.length > 18 ? "long" : undefined}
            onFocus={() => {
              if (!editing && !sending) edit();
            }}
            onChange={(event) => write(event.target.value)}
            className={cn("text-ink caret-tomato placeholder:font-medium placeholder:text-ink/60", css.field)}
          />
          {/* The line of the paper takes the ink as you write. */}
          <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-paper-deep">
            <span
              className={cn("block h-full origin-left rounded-full transition-transform duration-200 ease-out", problem ? "bg-tomato" : "bg-ink")}
              style={{ transform: `scaleX(${draft.length / LIMITS.pickLength})` }}
            />
          </span>
          <p
            id="letter-note"
            aria-live="polite"
            className={cn(
              "flex min-h-[1.9em] items-center justify-between gap-3 text-base leading-tight transition-opacity duration-200",
              problem ? "font-bold text-velvet" : "font-medium text-ink/75",
              !editing && "opacity-0",
            )}
          >
            {problem ?? (isLastLife ? "Em branco, você perde sua última vida." : "Em branco, você perde uma vida.")}
            {draft.length >= 30 ? (
              <span aria-hidden className="tabular-nums">
                {draft.length}/{LIMITS.pickLength}
              </span>
            ) : null}
          </p>
          <Stamp ref={stamp} isDown={!editing && stamped} className="bottom-0 right-0 sm:right-4" inkClassName={cn("bottom-1 right-0 bg-paper sm:bottom-1 sm:right-0", css.ink)} />
        </div>
      </Card>

      <div className={cn(LATE, css.actions)}>
        {editing ? (
          <Button type="submit" size="lg" silent pending={sending} disabled={!text} className={css.submit}>
            {my.answer === null ? "Entregar" : "Entregar de novo"}
          </Button>
        ) : (
          <>
            <Missing className="min-w-0 sm:mr-auto" />
            <Button tone="dark" onClick={edit} className="shrink-0">
              Mudar
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/** The jury, the audience, and in a duel everybody who is not in it. */
export function LetterWatch({ prompt, layoutId }: { prompt: Prompt; layoutId: string }) {
  const { round, my } = useRound();
  return (
    <div className={cn("text-center", css.writer)}>
      <Card prompt={prompt} layoutId={layoutId} />
      <div className={cn(LATE, css.watch)}>
        {round.duel ? null : <Delivered className={css.count} />}
        <p className="text-balance text-lg leading-snug text-sand">
          {my.role === "spectator"
            ? "Já já a mesa escolhe a pior resposta."
            : round.duel
              ? "Quem deixar em branco perde uma vida. Depois você vota no pior."
              : "Você está no júri: não escreve, mas vota no pior."}
        </p>
        <Missing />
      </div>
    </div>
  );
}
