"use client";

import { MessageCircleQuestion, ScrollText, Users } from "lucide-react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PlayerId, QuizTurn } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Button, Sheet } from "@/ui";
import { useRound } from "../GameProvider";
import { nameOf } from "../phases/finale/people";
import { useMarks } from "../phases/table/material";
import { useQuiz } from "./useQuiz";

type Page = { by: "question"; number: number } | { by: "person"; id: PlayerId };

const SILENCE = "Deixou em branco";

/**
 * Up to six questions with up to twelve answers each. One page at a time: a
 * question with what everybody said, or a person with everything they said.
 * The tabs are a strip on phones and a list with the whole questions wherever
 * there is room beside the page.
 */
export function QuizBoard({ start = null, className }: { start?: PlayerId | null; className?: string }) {
  const game = useRound();
  const { read } = useQuiz();
  const people = read[0]?.answers.map(({ playerId }) => playerId) ?? [];
  const [page, setPage] = useState<Page>(() =>
    start && people.includes(start) ? { by: "person", id: start } : { by: "question", number: read[0]?.number ?? 1 },
  );
  const scroller = useRef<HTMLDivElement>(null);
  const isByPerson = page.by === "person";
  const turn = isByPerson ? null : (read.find(({ number }) => number === page.number) ?? read[0]);
  const pageKey = isByPerson ? page.id : page.number;

  // Braces matter: newer browsers return a promise from scrollTo, and an effect may not.
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [pageKey]);

  function go(next: Page) {
    playSfx("answerFlip", { gain: 0.6 });
    setPage(next);
  }

  if (!turn && !isByPerson) return null;
  const Other = isByPerson ? MessageCircleQuestion : Users;
  return (
    <div className={cn("flex min-h-0 flex-col gap-1.5 sidebyside:flex-row sidebyside:gap-0", className)}>
      <div className="flex shrink-0 items-stretch gap-1.5 sidebyside:w-[38%] sidebyside:max-w-md sidebyside:flex-col sidebyside:gap-2 sidebyside:py-2">
        <Strip key={page.by} isScrolling={isByPerson} label={isByPerson ? "Pessoas" : "Perguntas"}>
          {isByPerson
            ? people.map((id) => (
                <Tab key={id} isOn={page.id === id} onClick={() => go({ by: "person", id })} className="max-w-36 px-3 sidebyside:max-w-none">
                  <span className="truncate text-lg sidebyside:text-xl">{nameOf(game, id)}</span>
                </Tab>
              ))
            : read.map(({ number, text }) => (
                <Tab
                  key={number}
                  isOn={turn?.number === number}
                  onClick={() => go({ by: "question", number })}
                  label={`Pergunta ${number}: ${text}`}
                  className="min-w-0 flex-1 px-1 sidebyside:flex-none sidebyside:px-3 sidebyside:short:mr-0 sidebyside:short:justify-center sidebyside:short:rounded-r-[0.7rem] sidebyside:short:px-1"
                >
                  <span className="display text-2xl sidebyside:short:text-xl">{number}</span>
                  <span className="hidden min-w-0 flex-1 text-left text-base leading-tight sidebyside:line-clamp-2 sidebyside:short:hidden lg:text-lg lg:leading-tight">{text}</span>
                </Tab>
              ))}
        </Strip>
        <button
          type="button"
          onClick={() => go(isByPerson ? { by: "question", number: read[0].number } : { by: "person", id: start && people.includes(start) ? start : people[0] })}
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[0.7rem] bg-ink/80 px-3 text-base font-semibold text-sand transition-transform duration-150 active:scale-95 sidebyside:mr-3"
        >
          <Other className="size-5 shrink-0" strokeWidth={2.6} aria-hidden />
          <span className="max-sm:not-sidebyside:sr-only">{isByPerson ? "Ver por pergunta" : "Ver por pessoa"}</span>
        </button>
      </div>

      <div className="paper flex min-h-0 min-w-0 flex-1 flex-col">
        <div ref={scroller} tabIndex={0} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4 short:px-4 short:py-2.5">
          <m.div key={pageKey} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            {turn ? <ByQuestion turn={turn} /> : page.by === "person" ? <ByPerson id={page.id} turns={read} /> : null}
          </m.div>
        </div>
      </div>
    </div>
  );
}

/** Names do not fit side by side on a phone: the strip slides, with the chosen one in sight. */
function Strip({ isScrolling, label, children }: { isScrolling: boolean; label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "no-scrollbar flex min-w-0 flex-1 gap-1.5 sidebyside:min-h-0 sidebyside:flex-col sidebyside:overflow-y-auto",
        // The last tabs fade out at the edge when there are more below.
        "sidebyside:pb-6 sidebyside:mask-[linear-gradient(180deg,#000_calc(100%-1.5rem),transparent)]",
        !isScrolling && "sidebyside:short:grid sidebyside:short:grid-cols-3 sidebyside:short:content-start sidebyside:short:pr-3",
        isScrolling && "overflow-x-auto overscroll-x-contain max-lg:not-sidebyside:mask-[linear-gradient(90deg,#000_calc(100%-1.5rem),transparent)] max-lg:not-sidebyside:pr-6",
      )}
    >
      {children}
    </div>
  );
}

function Tab({ isOn, onClick, label, className, children }: { isOn: boolean; onClick: () => void; label?: string; className?: string; children: ReactNode }) {
  const tab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isOn) tab.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [isOn]);
  return (
    <button
      ref={tab}
      type="button"
      aria-pressed={isOn}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex min-h-11 shrink-0 items-center justify-center gap-2.5 rounded-[0.7rem] font-semibold transition-[background-color,color,transform] duration-200 active:scale-95",
        "sidebyside:justify-start sidebyside:rounded-r-none sidebyside:py-1",
        isOn ? "bg-paper text-ink" : "bg-ink/80 text-sand sidebyside:mr-3 sidebyside:rounded-r-[0.7rem]",
        className,
      )}
    >
      {children}
    </button>
  );
}

function ByQuestion({ turn }: { turn: QuizTurn }) {
  const game = useRound();
  const asker = turn.askerId === game.me.id ? "Você perguntou" : `${nameOf(game, turn.askerId)} perguntou`;
  return (
    <>
      <p className="text-base font-medium leading-tight text-ink/75">{turn.isHouse ? "Pergunta da casa" : asker}</p>
      <h2 className="display mt-0.5 text-[1.6rem] leading-none text-velvet text-balance wrap-anywhere sm:text-3xl short:text-xl">{turn.text}</h2>
      <ul className={cn("mt-2 gap-x-5 sm:mt-3 sm:columns-2", turn.answers.length > 6 && "columns-2")}>
        {turn.answers.map(({ playerId, text }) => (
          <Marked key={playerId} mark={`${turn.number}:${playerId}`} text={text}>
            <span className="display block truncate text-lg leading-tight text-velvet sm:text-xl">
              {nameOf(game, playerId)}
              {playerId === game.me.id ? " (você)" : null}
            </span>
          </Marked>
        ))}
      </ul>
    </>
  );
}

function ByPerson({ id, turns }: { id: PlayerId; turns: readonly QuizTurn[] }) {
  const game = useRound();
  return (
    <>
      <h2 className="display truncate text-4xl leading-tight text-velvet sm:text-5xl short:text-2xl">
        {nameOf(game, id)}
        {id === game.me.id ? " (você)" : null}
      </h2>
      <ol className="mt-1 gap-x-6 sm:mt-3 sm:columns-2">
        {turns.map((turn) => (
          <Marked key={turn.number} mark={`${turn.number}:${id}`} text={turn.answers.find(({ playerId }) => playerId === id)?.text ?? null} isBig>
            <span className="block text-base leading-tight text-ink/75 wrap-anywhere">{turn.text}</span>
          </Marked>
        ))}
      </ol>
    </>
  );
}

/** An answer. A tap runs the highlighter over it, in both pages, for this player's eyes only. */
function Marked({ mark, text, isBig = false, children }: { mark: string; text: string | null; isBig?: boolean; children: ReactNode }) {
  const { round } = useRound();
  const [marks, toggleMark] = useMarks(round.id);
  const isMarked = marks.has(mark);
  return (
    <li className="break-inside-avoid">
      <button
        type="button"
        aria-pressed={isMarked}
        onClick={() => {
          playSfx("toggle", { gain: 0.6 });
          toggleMark(mark);
        }}
        className="block min-h-11 w-full py-1 text-left transition-transform duration-150 active:scale-[0.985]"
      >
        {children}
        <span
          className={cn(
            "box-decoration-clone rounded-[0.15rem] text-[1.0625rem] font-semibold leading-snug wrap-anywhere sm:text-xl",
            isBig && "text-xl sm:text-2xl",
            isMarked && "bg-tungsten shadow-[-0.2rem_0_0_var(--color-tungsten),0.2rem_0_0_var(--color-tungsten)]",
            !text && "font-medium italic text-ink/70",
          )}
        >
          {text ?? SILENCE}
        </span>
        <span className="sr-only">{isMarked ? "Grifada" : "Tocar para grifar"}</span>
      </button>
    </li>
  );
}

/** The board over another screen: while somebody writes a question, and at the ballot. */
export function QuizSheetButton({ start = null, className }: { start?: PlayerId | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const { read } = useQuiz();
  if (read.length === 0) return null;
  return (
    <>
      <Button tone="dark" onClick={() => setOpen(true)} aria-label="Ler todas as respostas" className={cn("min-h-14 shrink-0 px-4", className)}>
        <ScrollText className="size-6" strokeWidth={2.5} aria-hidden />
        <span className="hidden sm:inline short:hidden">Respostas</span>
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="As respostas" description="Toque numa resposta para grifar. Só você vê." wide className="flex px-4 sm:px-6">
        <QuizBoard start={start} className="h-[60dvh] w-full short:h-auto" />
      </Sheet>
    </>
  );
}
