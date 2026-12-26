"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { useRound } from "@/game/GameProvider";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { IconButton } from "@/ui";
import { PeekSecret } from "./opening/PeekSecret";
import { CallVote } from "./table/CallVote";
import { DrawingBoard } from "./table/DrawingBoard";
import { EASE_FALL, play, thump } from "./table/fx";
import { useMaterial } from "./table/material";
import { Script, ScriptSheet } from "./table/Script";

const FALL_AT = 500;
const FALL_MS = 380;
/** The question alone on stage, long enough to be read out loud. */
const SETTLE_AT = 3000;

/** The table talks; the screen holds the evidence. */
export function Discussion() {
  const { my } = useRound();
  const { drawing } = useMaterial();
  if (!drawing) return <Talk />;
  return (
    <DrawingBoard drawing={drawing} canGrow className="mx-auto h-full max-w-7xl px-3 pb-2 sm:px-6 lg:px-16 short:pr-18">
      <CallVote>{my.secret ? <PeekSecret /> : null}</CallVote>
    </DrawingBoard>
  );
}

function Talk() {
  const { round, my } = useRound();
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
    const { offsetHeight } = seat.current;
    const top = seat.current.parentElement!.getBoundingClientRect().top + seat.current.offsetTop - seat.current.parentElement!.offsetTop;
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

  return (
    <div ref={root} className="h-full">
      <div className="mx-auto flex h-full max-w-6xl flex-col gap-3 px-3 pb-2 short:gap-1 sm:px-6 lg:px-16">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
          {title ? (
            <div
              ref={seat}
              className={cn(
                "relative z-2 w-full max-w-3xl shrink-0 transition-transform duration-700 ease-stage motion-reduce:transition-none",
                step === 0 && "invisible",
                !settled && "translate-y-(--to-centre) scale-104 lg:scale-125",
              )}
            >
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
            </div>
          ) : null}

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
          <CallVote>{my.secret ? <PeekSecret /> : null}</CallVote>
        </div>
      </div>
    </div>
  );
}

/** The page under the question. Offers full height only when it does not fit. */
function Page({ shown }: { shown: boolean }) {
  const { isQuestion, noun } = useMaterial();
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
        "paper -mt-2 flex min-h-0 w-full flex-col transition-[opacity,transform] duration-600 ease-stage motion-reduce:transition-none",
        !shown && "-translate-y-16 opacity-0",
      )}
    >
      <div
        ref={scroller}
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain px-2 pb-3 pt-4 sm:px-6 sm:pb-5 sm:pt-7 short:pt-4",
          isCut && "mask-[linear-gradient(#000_calc(100%-2.5rem),transparent)] pb-12",
        )}
      >
        <Script
          shown={shown}
          className={cn("gap-x-8", isQuestion ? "sm:columns-2 lg:columns-3" : "columns-2 sm:columns-3")}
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

const PROMPTS = [
  "Quem falou pouco demais?",
  "Quem copiou a pista de alguém?",
  "Quem respirou fundo antes de falar?",
  "Quem tá concordando com todo mundo?",
  "Quem ainda não acusou ninguém?",
];

/** Nothing was written down: give the conversation a push instead. */
function OutLoud() {
  const { round } = useRound();
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="display display-shadow max-w-2xl text-5xl sm:text-7xl">{PROMPTS[round.number % PROMPTS.length]}</p>
      <p className="text-lg text-sand">As pistas foram ditas em voz alta. Puxa pela memória.</p>
    </div>
  );
}
