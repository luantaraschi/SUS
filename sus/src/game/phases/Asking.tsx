"use client";

import { RefreshCw } from "lucide-react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { LIMITS } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { serverNow, useLastCall } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Button, TextArea } from "@/ui";
import { CastMember } from "../CastMember";
import { useGameMutation, useRound } from "../GameProvider";
import quiz from "../quiz/quiz.module.css";
import { QuizSheetButton } from "../quiz/QuizBoard";
import { useQuiz } from "../quiz/useQuiz";
import { Limelight } from "./opening/Limelight";
import { PeekSecret } from "./opening/PeekSecret";
import { CallVote } from "./table/CallVote";
import { useKeyboardRoom } from "./table/useKeyboardRoom";

/** A turn older than this started before we were looking: no fanfare. */
const FRESH_MS = 2500;
/** Taps meant for whatever was under the thumb when the turn arrived. */
const SETTLE_MS = 600;
/** A question half written when time runs out goes up anyway. */
const LAST_CALL_MS = 1200;
const TYPING_EVERY_MS = 2500;

/** One person writes a question for the whole table, or taps a ready one. */
export function Asking() {
  const { round } = useRound();
  const { isMine } = useQuiz();
  const { phaseStartedAt } = round;

  useEffect(() => {
    stage.light(isMine ? "warm" : "suspense");
    stage.camera(isMine ? "tight" : "close");
    if (serverNow() - phaseStartedAt > FRESH_MS) return;
    if (isMine) {
      playSfx("turnMine");
      buzz([70, 50, 70, 50, 160]);
    } else {
      playSfx("turnPass");
    }
  }, [isMine, phaseStartedAt]);

  return isMine ? <Desk /> : <Waiting />;
}

/** Paper on top, ready questions under it. Side by side where the screen is wide. */
function Desk() {
  const { round } = useRound();
  const { offers } = useQuiz();
  const [ask, asking] = useGameMutation(api.game.match.ask);
  const [swap, swapping] = useGameMutation(api.game.match.swapQuestions);
  const [setTyping] = useGameMutation(api.game.social.setTyping, { silent: true });
  const [draft, setDraft] = useState("");
  const [bornAt] = useState(() => Date.now());
  const root = useRef<HTMLFormElement>(null);
  const typedAt = useRef(0);
  useKeyboardRoom(root);
  const seenAt = round.phaseStartedAt;
  const text = draft.trim();

  useLastCall(round.phaseEndsAt, LAST_CALL_MS, () => {
    if (text) void ask({ text, seenAt });
  });

  // Say "not typing" on the way out, whatever the way.
  useEffect(
    () => () => {
      if (typedAt.current > 0) void setTyping({ typing: false });
    },
    [setTyping],
  );

  function write(value: string) {
    const next = value.replace(/\n/g, " ");
    if (next.length > draft.length) playSfx("typing", { gain: 0.5 });
    setDraft(next);
    const now = Date.now();
    if (next && now - typedAt.current > TYPING_EVERY_MS) {
      typedAt.current = now;
      void setTyping({ typing: true });
    }
  }

  async function send(question: string) {
    if (!question || asking || Date.now() - bornAt < SETTLE_MS) return;
    buzz(20);
    if (await ask({ text: question, seenAt })) playSfx("ready");
  }

  return (
    <form
      ref={root}
      className="@container-size h-full"
      onSubmit={(event) => {
        event.preventDefault();
        void send(text);
      }}
    >
      <p role="status" className="sr-only">
        É a sua vez de perguntar.
      </p>
      <div className="mx-auto flex h-full max-w-6xl flex-col gap-3 px-3 pb-2 sidebyside:grid sidebyside:grid-cols-2 sidebyside:items-center sidebyside:gap-6 sm:px-6 sm:not-sidebyside:max-w-3xl sm:not-sidebyside:justify-center sm:not-sidebyside:gap-6 short:gap-3 short:px-3">
        <div className="flex shrink-0 flex-col gap-3 short:gap-2">
          <div className="paper -rotate-[0.6deg] px-4 pb-3 pt-3 sm:px-8 sm:pb-6 sm:pt-7 short:px-4 short:py-2 lg:px-9">
            <h2 className="display text-[1.9rem] leading-none sm:text-5xl short:text-2xl [@container(max-height:24rem)]:text-2xl">Pergunte para a mesa</h2>
            <TextArea
              label="Sua pergunta"
              hideLabel
              name="question"
              autoComplete="off"
              enterKeyHint="send"
              counter
              placeholder="Vale tudo, menos o nome do cartão"
              rows={2}
              maxLength={LIMITS.askLength}
              value={draft}
              onChange={(event) => write(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(text);
                }
              }}
              className={cn(
                "mt-1.5 rounded-none bg-transparent px-0 py-0 text-xl font-semibold leading-8 caret-tomato shadow-none outline-none focus-visible:outline-none",
                "bg-[repeating-linear-gradient(transparent_0_1.9rem,var(--color-paper-deep)_1.9rem_2rem)] bg-local",
                "placeholder:font-medium placeholder:text-ink/60 sm:mt-3 sm:text-2xl sm:leading-8 short:mt-1",
              )}
            />
          </div>
          <div className="flex items-stretch gap-3">
            <Button type="submit" size="lg" silent pending={asking} disabled={!text} className="min-w-0 flex-1 max-sm:min-h-14 max-sm:text-2xl short:min-h-14 short:text-2xl">
              Perguntar
            </Button>
            <PeekSecret className="max-sm:h-14 short:h-14" />
          </div>
        </div>

        <section aria-label="Perguntas prontas" className="flex min-h-0 flex-col gap-1.5 sm:not-sidebyside:shrink sidebyside:max-h-full">
          <div className="flex shrink-0 items-center justify-between gap-3">
            <h3 className="text-lg font-semibold leading-tight">Ou mande uma pronta</h3>
            <button
              type="button"
              disabled={swapping || asking}
              onClick={() => {
                playSfx("answerFlip");
                void swap({ seenAt });
              }}
              className="flex min-h-11 items-center gap-2 rounded-[0.8rem] bg-ink/80 px-4 text-base font-semibold text-tungsten transition-transform duration-150 active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={cn("size-4.5", swapping && "animate-spin motion-reduce:animate-none")} strokeWidth={3} aria-hidden />
              Trocar
            </button>
          </div>
          <ul className="no-scrollbar -mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain px-1 pb-2 pt-0.5 short:gap-1.5">
            {offers.map((offer, index) => (
              <m.li
                key={offer}
                initial={{ opacity: 0, x: 36, rotate: 2 }}
                animate={{ opacity: 1, x: 0, rotate: index % 2 ? 0.4 : -0.4 }}
                transition={{ type: "spring", stiffness: 380, damping: 28, delay: index * 0.05 }}
              >
                <button
                  type="button"
                  disabled={asking}
                  onClick={() => void send(offer)}
                  className="paper block min-h-12 w-full px-4 py-2 text-left text-[1.0625rem] font-semibold leading-snug transition-transform duration-150 active:scale-97 sm:py-3 sm:text-xl short:min-h-11 short:py-1.5 short:text-base short:leading-tight"
                >
                  {offer}
                </button>
              </m.li>
            ))}
          </ul>
        </section>
      </div>
    </form>
  );
}

/** Everybody else watches them think, and may go back over what was said. */
function Waiting() {
  const { my } = useRound();
  const { asker, current, read } = useQuiz();
  if (!asker || !current) return null;
  const isAway = !asker.isOnline && !asker.isBot;
  const canSee = my.role === "crew" || my.role === "impostor";
  const line = isAway ? "Caiu a conexão. Vai uma pergunta da casa." : read.length > 0 ? "está bolando a próxima pergunta" : "está bolando a primeira pergunta";
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col short:flex-row short:items-center short:gap-4 short:px-3">
      <p role="status" className="sr-only">
        {asker.name} {line}.
      </p>
      <section aria-label="Quem pergunta" className="relative flex min-h-0 flex-1 flex-col items-center justify-end px-4 short:h-full short:pb-2">
        <Limelight />
        <div className="relative grid min-h-0 w-full flex-1 [container-type:size]">
          <div className="relative w-[min(98cqh,74cqw,30rem)] place-self-end justify-self-center">
            <CastMember key={asker.id} player={asker} talking={false} showName={false} eager sizes="480px" />
            <Doubt />
          </div>
        </div>
        <m.div
          initial={{ y: 26, scale: 0.86 }}
          animate={{ y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 24 }}
          className="felt felt-velvet relative z-1 -mt-4 w-full max-w-md px-6 py-2.5 text-center text-paper sm:py-4"
        >
          <h2 className="display truncate pb-0.5 text-3xl sm:text-5xl short:text-2xl">{asker.name}</h2>
          <p className="mt-0.5 text-base font-medium leading-snug sm:text-lg">{line}</p>
        </m.div>
      </section>
      <div className="relative z-1 mx-auto w-full max-w-xl px-3 py-3 short:w-1/2 lg:pb-5">
        <CallVote quiet>
          {canSee ? <PeekSecret /> : null}
          <QuizSheetButton className="min-h-16" />
        </CallVote>
      </div>
    </div>
  );
}

/** Question marks rising from a head at work. */
function Doubt() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 motion-reduce:hidden">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className={cn(quiz.doubt, "display display-shadow absolute top-[8%] text-6xl text-tungsten sm:text-7xl short:text-4xl")}
          style={{ left: ["74%", "8%", "62%"][index], animationDelay: `${index}s` }}
        >
          ?
        </span>
      ))}
    </span>
  );
}
