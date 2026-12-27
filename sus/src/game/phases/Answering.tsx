"use client";

import { useEffect, useRef } from "react";
import { LIMITS } from "../../../convex/game/types";
import { useRound } from "@/game/GameProvider";
import { useQuiz } from "@/game/quiz/useQuiz";
import { cn } from "@/lib/cn";
import { Button, TextArea } from "@/ui";
import { PeekSecret } from "./opening/PeekSecret";
import { LetterRound } from "../letter/LetterRound";
import { Delivered, Missing, Stamp, useAnswerSheet } from "./answering/sheet";
import { useKeyboardRoom } from "./table/useKeyboardRoom";

export function Answering() {
  const { round, my, me } = useRound();
  const { current } = useQuiz();
  if (round.prompt) return <LetterRound prompt={round.prompt} />;
  if (current) {
    const question = current.text ?? "";
    return round.gate.eligibleIds.includes(me.id) && my.secret ? <AnswerSheet question={question} isQuiz /> : <Watching question={question} isQuiz />;
  }
  if (round.gate.eligibleIds.includes(me.id) && my.secret) return <AnswerSheet question={my.secret.text} />;
  return <Watching question={my.role === "master" ? (my.secret?.text ?? null) : null} />;
}

/** One sheet of paper: the question on top, the answer written under it. */
function AnswerSheet({ question, isQuiz = false }: { question: string; isQuiz?: boolean }) {
  const { my } = useRound();
  const { draft, text, write, editing, edit, stamped, sending, deliver, sheet, stamp, field } = useAnswerSheet<HTMLTextAreaElement>();
  const root = useRef<HTMLFormElement>(null);
  const limit = isQuiz ? LIMITS.shortAnswerLength : LIMITS.answerLength;
  const delivered = !editing;
  useKeyboardRoom(root);

  useEffect(() => {
    if (editing) field.current?.focus({ preventScroll: true });
  }, [editing, field]);

  return (
    <form
      ref={root}
      className="@container-size h-full"
      onSubmit={(event) => {
        event.preventDefault();
        void deliver();
      }}
    >
      <div className="mx-auto flex h-full max-w-3xl flex-col justify-center gap-3 px-4 py-2 [@container(min-height:30rem)]:gap-5 sm:px-6 [@container(max-height:11rem)_and_(min-width:30rem)]:max-w-none! [@container(max-height:11rem)_and_(min-width:30rem)]:flex-row! [@container(max-height:11rem)_and_(min-width:30rem)]:items-center! [@container(max-height:11rem)_and_(min-width:30rem)]:py-1!">
        {/* Lying down with the keyboard up, the button moves to the side of the paper. */}
        <div
          ref={sheet}
          className="paper [@container(max-height:11rem)_and_(min-width:30rem)]:max-h-full! [@container(max-height:11rem)_and_(min-width:30rem)]:flex-1! flex min-h-0 shrink origin-bottom flex-col -rotate-[0.6deg] transition-transform duration-500 ease-stage starting:-translate-y-[70cqh] starting:-rotate-6 motion-reduce:transition-none motion-reduce:starting:translate-y-0"
        >
          <h2
            className={cn(
              "display no-scrollbar min-h-0 overflow-y-auto px-5 pb-3 pt-5 wrap-anywhere",
              "[@container(max-height:20rem)]:pb-1.5 [@container(max-height:20rem)]:pt-2 sm:px-9 sm:[@container(min-height:26rem)]:pt-8",
              question.length > 90
                ? "text-[1.6rem] [@container(max-height:20rem)]:text-lg [@container(min-height:30rem)]:text-3xl sm:[@container(min-height:26rem)]:text-4xl"
                : "text-[1.75rem] [@container(max-height:20rem)]:text-[1.35rem] [@container(min-height:26rem)]:text-4xl sm:[@container(min-height:26rem)]:text-6xl",
              // The list of who is missing may take two lines under the paper.
              isQuiz && delivered && "max-sm:[@container(max-height:30rem)]:text-[1.35rem]",
              "leading-none [@container(max-height:11rem)_and_(min-width:30rem)]:px-4! [@container(max-height:11rem)_and_(min-width:30rem)]:pb-0! [@container(max-height:11rem)_and_(min-width:30rem)]:pt-1! [@container(max-height:11rem)_and_(min-width:30rem)]:text-base!",
            )}
          >
            {isQuiz ? <Asker /> : null}
            {question}
          </h2>

          <div className="relative shrink-0 px-5 pb-4 [@container(max-height:20rem)]:pb-2 sm:px-9 sm:pb-7 [@container(max-height:11rem)_and_(min-width:30rem)]:px-4! [@container(max-height:11rem)_and_(min-width:30rem)]:pb-1!">
            <TextArea
              ref={field}
              label="Sua resposta"
              hideLabel
              name="answer"
              autoComplete="off"
              enterKeyHint="send"
              placeholder="Escreva sua resposta"
              rows={isQuiz ? 2 : 3}
              maxLength={limit}
              value={draft}
              readOnly={delivered}
              onFocus={() => {
                if (delivered && !sending) edit();
              }}
              onChange={(event) => write(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void deliver();
                }
              }}
              className={cn(
                "rounded-none bg-transparent px-0 py-0 text-xl font-semibold leading-8 caret-tomato shadow-none outline-none focus-visible:outline-none",
                "bg-[repeating-linear-gradient(transparent_0_1.9rem,var(--color-paper-deep)_1.9rem_2rem)] bg-local",
                "placeholder:font-medium placeholder:text-ink/60 [@container(max-height:20rem)]:h-[clamp(2rem,35cqh-3rem,4rem)] [@container(max-height:11rem)_and_(min-width:30rem)]:h-8! sm:text-2xl sm:leading-8",
              )}
            />
            <Ink length={draft.length} limit={limit} hidden={delivered} />
            <Stamp ref={stamp} isDown={delivered && stamped} />
          </div>
        </div>

        <div className="flex min-h-16 shrink-0 items-center justify-center gap-4 [@container(max-height:20rem)]:min-h-13">
          {delivered ? (
            <>
              <Missing className="min-w-0 flex-1" />
              <Button tone="dark" onClick={edit} className="shrink-0">
                Mudar
              </Button>
            </>
          ) : (
            <Button
              type="submit"
              size="lg"
              silent
              pending={sending}
              disabled={!text}
              className="w-full sm:w-auto sm:min-w-80 [@container(max-height:11rem)_and_(min-width:30rem)]:w-auto! [@container(max-height:11rem)_and_(min-width:30rem)]:min-w-0! [@container(max-height:11rem)_and_(min-width:30rem)]:px-6! [@container(max-height:20rem)]:min-h-13 [@container(max-height:20rem)]:text-2xl"
            >
              {my.answer === null ? "Entregar" : "Entregar de novo"}
            </Button>
          )}
          {isQuiz ? <PeekSecret /> : null}
        </div>
      </div>
    </form>
  );
}

/** Whose idea the question was. */
function Asker() {
  const { nameOf } = useRound();
  const { current, isMine } = useQuiz();
  if (!current) return null;
  return (
    <span className="mb-1.5 block font-sans text-base font-semibold leading-tight tracking-normal text-ink/75 sm:text-lg [@container(max-height:20rem)]:hidden">
      {current.isHouse ? "A casa pergunta" : isMine ? "Você perguntou, e responde também" : `${nameOf(current.askerId)} pergunta`}
    </span>
  );
}

/** The counter: an ink stroke that runs across the paper as you write. */
function Ink({ length, limit, hidden }: { length: number; limit: number; hidden: boolean }) {
  const left = limit - length;
  const near = left <= Math.min(40, limit / 3);
  return (
    <div
      className={cn(
        "mt-2 flex items-center gap-3 transition-opacity duration-200 [@container(max-height:20rem)]:mt-1",
        hidden && "opacity-0",
      )}
      aria-hidden={hidden || undefined}
    >
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-paper-deep/60">
        <span
          className={cn(
            "block h-full origin-left rounded-full bg-ink transition-transform duration-200 ease-out",
            left === 0 && "bg-tomato",
          )}
          style={{ transform: `scaleX(${length / limit})` }}
        />
      </span>
      <span
        className={cn("w-14 text-right text-base tabular-nums text-ink/75", near && "font-bold", left === 0 && "text-velvet")}
      >
        {length}/{limit}
      </span>
    </div>
  );
}

/** Master and spectators: nothing to write, only a table to watch. */
function Watching({ question, isQuiz = false }: { question: string | null; isQuiz?: boolean }) {
  const { my } = useRound();
  return (
    <div className="@container-size h-full">
      <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center gap-3 px-4 text-center [@container(min-height:28rem)]:gap-6">
        {question ? (
          <p
            className={cn(
              "paper display w-fit -rotate-1 px-6 py-4 wrap-anywhere [@container(min-height:28rem)]:py-7 sm:px-10",
              question.length > 90
                ? "text-xl [@container(min-height:28rem)]:text-3xl sm:[@container(min-height:28rem)]:text-4xl"
                : "text-2xl [@container(min-height:28rem)]:text-4xl sm:[@container(min-height:28rem)]:text-5xl",
              "leading-none",
            )}
          >
            {question}
          </p>
        ) : null}
        <Delivered className="text-4xl [@container(min-height:28rem)]:text-5xl sm:[@container(min-height:28rem)]:text-7xl" />
        <p className="max-w-md text-lg leading-snug text-sand [@container(max-height:16rem)]:hidden">
          {my.role === "master"
            ? "A mesa está respondendo à sua pergunta. Repare em quem demora."
            : isQuiz
              ? "Cada um responde pelo nome do próprio cartão. Repare em quem demora."
              : "Alguém recebeu uma pergunta diferente. Repare em quem demora."}
        </p>
        <Missing />
      </div>
    </div>
  );
}
