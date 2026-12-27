"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { CityTalk } from "@/game/city/CityTalk";
import { useRound } from "@/game/GameProvider";
import { PromptSign } from "@/game/letter/PromptSign";
import { QuizBoard } from "@/game/quiz/QuizBoard";
import { ScaleSign } from "@/game/scale/ScaleSign";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { IconButton } from "@/ui";
import type { Talk as TalkWords } from "../modes";
import { PeekSecret } from "./opening/PeekSecret";
import { CallVote } from "./table/CallVote";
import { DrawingBoard } from "./table/DrawingBoard";
import { EASE_FALL, play, thump } from "./table/fx";
import { useMaterial } from "./table/material";
import { OrdersTalk } from "./table/OrdersTalk";
import { PICKS, Script, ScriptSheet } from "./table/Script";

const FALL_AT = 500;
const FALL_MS = 380;
/** The question alone on stage, long enough to be read out loud. */
const SETTLE_AT = 3000;

/** Phones on their side: the sign of the round on one half, what was said on the other. */
const BESIDE = "short:min-[36rem]:flex-row short:min-[36rem]:items-start short:min-[36rem]:gap-3";

/** The table talks; the screen holds the evidence. */
export function Discussion() {
  const { round } = useRound();
  const { drawing, quiz, orders } = useMaterial();
  if (quiz) {
    return (
      <div className="mx-auto flex h-full max-w-6xl flex-col gap-3 px-3 pb-2 short:gap-1.5 sm:px-6 lg:px-16">
        <QuizBoard className="flex-1" />
        <div className="mx-auto w-full max-w-xl shrink-0">
          <CallVote>
            <PeekSecret />
          </CallVote>
        </div>
      </div>
    );
  }
  if (orders) return <OrdersTalk orders={orders} />;
  if (round.city) return <CityTalk />;
  if (!drawing) return <Talk />;
  return (
    <DrawingBoard drawing={drawing} canGrow className="mx-auto h-full max-w-7xl px-3 pb-2 sm:px-6 lg:px-16 short:pr-18">
      <CallVote>
        <PeekSecret />
      </CallVote>
    </DrawingBoard>
  );
}

function Talk() {
  const { round } = useRound();
  const { isQuestion, title, hasWords } = useMaterial();
  // In master mode the audience has no question of its own to watch fall.
  const hasDrop = isQuestion && title !== null;
  const root = useRef<HTMLDivElement>(null);
  const seat = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const step = useTimeline(round.phaseStartedAt, hasDrop ? [FALL_AT, SETTLE_AT] : [0, 0]);
  const settled = step >= 2;

  // The layout never moves: the question only travels from the centre to its seat.
  useLayoutEffect(() => {
    if (!root.current || !seat.current) return;
    const stageBox = root.current.getBoundingClientRect();
    const middle = stageBox.top + stageBox.height * 0.46;
    const { offsetHeight, offsetTop, offsetParent } = seat.current;
    const top = offsetParent!.getBoundingClientRect().top + offsetTop;
    seat.current.style.setProperty("--to-centre", `${Math.round(middle - top - offsetHeight / 2)}px`);
  }, []);

  useBeats(
    round.phaseStartedAt,
    hasDrop
      ? [
          {
            at: FALL_AT,
            run: () =>
              void play(
                slip.current,
                [
                  { transform: "translate3d(0, -120vh, 0) rotate(-9deg)", easing: EASE_FALL },
                  { transform: "translate3d(0, 0, 0) rotate(0deg)" },
                ],
                { duration: FALL_MS },
              ),
          },
          {
            at: FALL_AT + FALL_MS,
            run: () => {
              stage.shake();
              thump(slip.current, 0.06);
              buzz([30, 40, 20]);
              playSfx("gasp");
              const box = slip.current?.getBoundingClientRect();
              if (box) stage.burst("ballots", { x: box.left + box.width / 2, y: box.bottom, amount: 14 });
            },
          },
        ]
      : [],
  );

  const head = title ? (
    <div
      ref={seat}
      className={cn(
        "relative z-2 w-full max-w-3xl shrink-0 transition-transform duration-700 ease-stage motion-reduce:transition-none",
        step === 0 && "invisible",
        !settled && "translate-y-(--to-centre) scale-104 lg:scale-125",
        round.scale && "short:min-[36rem]:w-[46%]",
        round.prompt && ["mt-auto pt-2.5 short:mt-3 short:pt-0", !settled && "scale-140 lg:scale-175"],
      )}
    >
      {round.scale ? (
        <ScaleSign scale={round.scale} slim={!hasWords} className={hasWords ? undefined : "mx-auto max-w-xl [@media(max-height:39rem)]:[--ruler-h:2.2rem]"} />
      ) : round.prompt ? (
        // Pinned over the edge of the page. What it asks about is on the sign above.
        <div ref={slip} className="felt felt-tungsten mx-auto w-fit origin-bottom -rotate-1 px-5 pb-1.5 pt-1 text-ink [--lift:0.2rem] [--radius-felt:0.6rem] after:hidden sm:px-7 sm:pb-2.5 sm:pt-2 lg:[@media(max-height:44rem)]:pb-1.5 lg:[@media(max-height:44rem)]:pt-1">
          <h2 className="display text-[1.6rem] sm:text-4xl lg:[@media(max-height:44rem)]:text-3xl short:text-2xl">Quem deu o pior?</h2>
        </div>
      ) : (
        <div ref={slip} className="felt felt-velvet origin-bottom px-9 py-3 short:py-2 text-center [--radius-felt:0.7rem] sm:px-10 sm:py-6">
          <h2
            className={cn(
              "display display-shadow text-paper wrap-anywhere",
              title.length > 90 ? "text-xl sm:text-3xl" : "text-[1.4rem] [@media(min-height:44rem)]:text-[1.75rem] sm:text-5xl short:text-2xl",
              "leading-none",
            )}
          >
            {title}
          </h2>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div ref={root} className="h-full">
      <div className="mx-auto flex h-full max-w-6xl flex-col gap-3 px-3 pb-2 short:gap-1 sm:px-6 lg:px-16">
        <div className={cn("flex min-h-0 flex-1 flex-col items-center justify-center", (round.scale || round.prompt) && BESIDE, round.prompt && "short:min-[36rem]:flex-row-reverse")}>
          {round.prompt ? (
            // The sign hangs where the reveal and the ballot have it, and the rest centres below.
            <div className="contents short:min-[36rem]:block short:min-[36rem]:w-[44%] short:min-[36rem]:shrink-0">
              <PromptSign prompt={round.prompt} slim className="max-w-[40.5rem] shrink-0 pt-1" />
              {head}
            </div>
          ) : (
            head
          )}

          {isQuestion || hasWords ? (
            <Page shown={settled} />
          ) : (
            <OutLoud />
          )}
        </div>

        <div
          className={cn(
            "mx-auto w-full max-w-xl shrink-0 transition-[opacity,transform] duration-500 ease-stage motion-reduce:transition-none",
            !settled && "pointer-events-none scale-95 opacity-0",
          )}
          inert={!settled}
        >
          <CallVote>
        <PeekSecret />
      </CallVote>
        </div>
      </div>
    </div>
  );
}

/** The page under the question. Offers full height only when it does not fit. */
function Page({ shown }: { shown: boolean }) {
  const { round } = useRound();
  const { lines, isBrief, noun } = useMaterial();
  const scroller = useRef<HTMLDivElement>(null);
  const [isCut, setIsCut] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setIsCut(el.scrollHeight > el.clientHeight + 8));
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      inert={!shown}
      className={cn(
        "paper -mt-2 flex max-h-full min-h-0 w-full min-w-0 flex-col transition-[opacity,transform] duration-600 ease-stage motion-reduce:transition-none",
        !shown && "-translate-y-16 opacity-0",
        round.prompt && "not-short:mb-auto",
      )}
    >
      <div
        ref={scroller}
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain px-2 pb-3 pt-4 sm:px-6 sm:pb-5 sm:pt-7 short:pt-4",
          round.prompt && "lg:[@media(max-height:44rem)]:pb-2 lg:[@media(max-height:44rem)]:pt-5",
          isCut && "mask-[linear-gradient(#000_calc(100%-2.5rem),transparent)] pb-12",
        )}
      >
        <Script
          shown={shown}
          className={cn("gap-x-8", round.prompt ? [PICKS, "gap-x-2 sm:gap-x-6 short:max-lg:grid-cols-2", lines.length > 3 && "lg:grid-cols-4"] : isBrief ? "columns-2 sm:columns-3" : "sm:columns-2 lg:columns-3", round.scale && "short:max-lg:columns-2")}
        />
      </div>
      {isCut ? (
        <IconButton
          label={`Abrir todas as ${noun}`}
          onClick={() => setOpen(true)}
          className="absolute -bottom-2 right-2 bg-velvet hover:bg-velvet"
        >
          <Maximize2 className="size-5" strokeWidth={3} />
        </IconButton>
      ) : null}
      <ScriptSheet open={open} onOpenChange={setOpen} />
    </div>
  );
}

const promptsFor = ({ the }: TalkWords) => [
  "Quem falou pouco demais?",
  `Quem copiou ${the} de alguém?`,
  "Quem respirou fundo antes de falar?",
  "Quem tá concordando com todo mundo?",
  "Quem ainda não acusou ninguém?",
];

/** Nothing was written down: give the conversation a push instead. */
function OutLoud() {
  const { round } = useRound();
  const { talk } = useMaterial();
  const prompts = promptsFor(talk);
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center [@media(max-height:46rem)]:py-4 [@media(max-height:42rem)]:gap-1 [@media(max-height:42rem)]:py-2">
      <p
        className={cn(
          "display display-shadow max-w-2xl text-5xl short:text-4xl",
          // As tall as the window allows, or it pushes the sign under the top bar.
          round.scale
            ? "max-sm:[@media(max-height:44rem)]:text-[clamp(1.75rem,14dvh-3.3rem,2.25rem)] sm:not-short:text-[clamp(2rem,15dvh-4.3rem,4.5rem)]"
            : "sm:not-short:text-[clamp(2.25rem,16dvh-4.2rem,4.5rem)]",
        )}
      >
        {prompts[round.number % prompts.length]}
      </p>
      <p className="text-lg text-sand">{talk.outLoud}</p>
    </div>
  );
}
