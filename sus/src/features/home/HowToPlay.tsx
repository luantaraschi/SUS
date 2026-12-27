"use client";

import { ArrowLeft } from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { encodeInk, INK, type Point } from "../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import cityCss from "@/game/city/city.module.css";
import { HouseArt } from "@/game/city/Sky";
import castCss from "@/game/cast.module.css";
import { Paper, PEN_WIDTH } from "@/game/drawing/Paper";
import { inkPath, tidyInk } from "@/game/drawing/path";
import { penOf } from "@/game/drawing/pens";
import { pull, toGrid, type OpenStroke } from "@/game/drawing/stroke";
import { PromptSign } from "@/game/letter/PromptSign";
import { Bulbs } from "@/game/lives/Bulbs";
import { Needle, Ruler, shiftTo } from "@/game/scale/Ruler";
import { sayScale } from "@/game/scale/ScaleSign";
import { cn } from "@/lib/cn";
import { buzz, Puppet, type CastId } from "@/stage";
import { Button, IconButton, Sheet } from "@/ui";
import { ThreeTwoOne } from "./ThreeTwoOne";

const POP = { type: "spring", stiffness: 420, damping: 24 } as const;

/** Little scenes that teach by being played. One idea each. */
const SCENES = [Envelopes, Suspect, Question, Master, Drawing, Sisters, ZeroToTen, LastBulb, SleepingTown, Doubles, ThreeTwoOne];
const TITLES = [
  "Abra os envelopes", "Ache quem finge", "No modo Pergunta", "No modo Mestre", "No modo Desenho", "No modo Irmãs", "No modo De 0 a 10",
  "No modo Lanterna",
  "No modo Cidade dorme",
  "No modo Sósia",
  "No modo Três, dois, um!",
];

export function HowToPlay({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [at, setAt] = useState(0);
  const [way, setWay] = useState(1);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    // Rewind while nobody is looking, not while the sheet is leaving.
    setWasOpen(open);
    if (open) setAt(0);
  }
  const Scene = SCENES[at];
  const isLast = at === SCENES.length - 1;

  const go = (next: number) => {
    setWay(next > at ? 1 : -1);
    setAt(next);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Como joga"
      wide
      className="px-0 py-0"
      footer={
        <nav aria-label="Cenas" className="flex items-center justify-between gap-3">
          {/* Stays focusable on the first scene, so the keyboard is not thrown out of the sheet. */}
          <IconButton
            label="Cena anterior"
            aria-disabled={at === 0}
            onClick={() => at > 0 && go(at - 1)}
            className="bg-ink transition-[transform,opacity] aria-disabled:pointer-events-none aria-disabled:opacity-40"
          >
            <ArrowLeft className="size-5" strokeWidth={3} />
          </IconButton>
          {/* Too many to be touched on a small phone: they only show how far it goes. */}
          <span aria-hidden className="flex min-w-0 items-center gap-1 sm:gap-2.5">
            {TITLES.map((title, i) => (
              <span
                key={title}
                className={cn(
                  "size-2.5 rounded-full transition-[transform,background-color] duration-300 ease-pop sm:size-3.5",
                  i === at ? "scale-140 bg-tungsten sm:scale-125" : "bg-ink shadow-[inset_0_0_0_2px_#8a5a5c]",
                )}
              />
            ))}
          </span>
          <Button className="shrink-0 px-4 sm:px-6" tone={isLast ? "tomato" : "tungsten"} onClick={() => (isLast ? onOpenChange(false) : go(at + 1))}>
            {isLast ? "Bora!" : "Próxima"}
          </Button>
        </nav>
      }
    >
      <section
        aria-label={`Cena ${at + 1} de ${SCENES.length}: ${TITLES[at]}`}
        className="relative h-[24rem] overflow-hidden sm:h-[26rem] lg:h-[min(33rem,60dvh)]"
      >
        <AnimatePresence initial={false} custom={way}>
          <m.div
            key={at}
            custom={way}
            variants={{
              enter: (side: number) => ({ x: `${side * 60}%`, opacity: 0 }),
              here: { x: 0, opacity: 1 },
              gone: (side: number) => ({ x: `${side * -60}%`, opacity: 0 }),
            }}
            initial="enter"
            animate="here"
            exit="gone"
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="absolute inset-0 flex flex-col"
          >
            <Scene />
          </m.div>
        </AnimatePresence>
      </section>
    </Sheet>
  );
}

/** Stage above, one sentence below. The sentence answers what was just done. */
export function Frame({ title, children, line }: { title: string; children: ReactNode; line: ReactNode }) {
  return (
    <>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-ink bg-[url(/art/stage/palco-paisagem.webp)] bg-cover bg-[50%_88%]">
        {children}
      </div>
      <div className="relative z-1 h-27 shrink-0 px-6 pt-4 max-[23.4rem]:h-29 max-[21rem]:h-31 max-[23.4rem]:px-5 max-[23.4rem]:pt-3">
        <h3 className="display text-2xl text-tungsten">{title}</h3>
        <p aria-live="polite" className="mt-1 text-lg leading-snug max-[23.4rem]:text-base">
          {line}
        </p>
      </div>
    </>
  );
}

/** Hides where the puppets end, and holds whatever is on the counter. */
export function Counter({ children }: { children?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-velvet-deep bg-[url(/art/stage/bancada.webp)] bg-[length:auto_100%] bg-center bg-repeat-x">
      {children}
    </div>
  );
}

/* 1. Everybody has the same word but one. ------------------------------- */

const HANDS: { id: CastId; word: string | null }[] = [
  { id: "caramelo", word: "Coxinha" },
  { id: "onca", word: "Coxinha" },
  { id: "pombo", word: null },
];

function Envelopes() {
  const [opened, setOpened] = useState<CastId[]>([]);
  const foundSus = opened.includes("pombo");
  const all = opened.length === HANDS.length;

  return (
    <Frame
      title="Cada celular recebe um envelope"
      line={
        !opened.length
          ? "Toque nos três para ver o que veio."
          : all
            ? "Quem tirou o SUS não sabe a palavra. E vai jurar que sabe."
            : foundSus
              ? "Opa. Esse aí não ganhou palavra nenhuma."
              : "A mesma palavra. Continua abrindo."
      }
    >
      {all ? <GreenGlow /> : null}
      <ul className="absolute inset-0 flex items-end justify-center gap-1 px-2">
        {HANDS.map(({ id, word }) => {
          const isOpen = opened.includes(id);
          return (
            <li key={id} className="relative w-1/3 max-w-40 lg:max-w-52">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-label={isOpen ? (word ? `Palavra: ${word}` : "Este é o SUS") : "Abrir envelope"}
                onClick={() => {
                  if (isOpen) return;
                  playSfx("envelopeOpen");
                  buzz(12);
                  setOpened((list) => [...list, id]);
                }}
                className="block w-full"
              >
                <Puppet
                  seed={id}
                  pose={isOpen && !word ? "flagra" : "base"}
                  eager
                  sizes="(min-width: 64rem) 208px, 160px"
                  className="mb-13 sm:mb-16 lg:mb-21"
                />
                <span className="absolute inset-x-0 bottom-0 block h-28 sm:h-32 lg:h-40">
                  <m.span
                    className={cn(
                      "absolute inset-x-[6%] bottom-3 block rounded-paper px-1 pb-10 pt-1.5 text-center lg:pb-18 text-ink",
                      word ? "bg-paper" : "bg-sus",
                    )}
                    initial={false}
                    animate={{ y: isOpen ? "-12%" : "35%", opacity: isOpen ? 1 : 0, rotate: isOpen ? -2 : 0 }}
                    transition={POP}
                  >
                    <span className="display block whitespace-nowrap text-[clamp(1.05rem,5vw,1.25rem)] sm:text-2xl lg:text-3xl">{word ?? "Você é o SUS"}</span>
                  </m.span>
                  <Envelope open={isOpen} className="absolute inset-x-[2%] bottom-1 w-[96%]" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

function Envelope({ open, className }: { open: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("block aspect-[512/212] overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img
        src={open ? "/art/props/envelope-aberto.webp" : "/art/props/envelope-fechado.webp"}
        alt=""
        width={512}
        height={512}
        className="absolute bottom-[-46%] left-0 block w-full"
      />
    </span>
  );
}

/* 2. Clues give people away; the ballot box settles it. ------------------ */

const CLUES: { id: CastId; clue: string }[] = [
  { id: "caramelo", clue: "Festa de criança" },
  { id: "pombo", clue: "É... bom, né?" },
  { id: "onca", clue: "Tem catupiry" },
];

function Suspect() {
  const [vote, setVote] = useState<CastId | null>(null);
  const caught = vote === "pombo";

  return (
    <Frame
      title="Uma pista cada, depois a urna"
      line={
        !vote
          ? "A palavra é coxinha. Toque em quem está enrolando."
          : caught
            ? "Pegou! Mas se o SUS acertar a palavra no chute final, rouba os pontos."
            : "Era inocente, e o SUS escapou. Tenta outra vez."
      }
    >
      {caught ? <GreenGlow /> : null}
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {CLUES.map(({ id, clue }, i) => (
          <li key={id} className="w-1/3 max-w-40 lg:max-w-52">
            <button
              type="button"
              aria-label={`Votar em quem disse: ${clue}`}
              aria-pressed={vote === id}
              onClick={() => {
                playSfx(id === "pombo" ? "guessRight" : "ballotDrop");
                buzz(id === "pombo" ? [20, 40, 60] : 14);
                setVote(id);
              }}
              className="block w-full"
            >
              <m.span
                className="relative mx-auto mb-2 block w-fit rounded-paper bg-paper px-2.5 py-1.5 text-base font-semibold leading-tight text-ink shadow-[0_0.12rem_0_var(--color-paper-deep)]"
                initial={{ scale: 0, y: 16 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ ...POP, delay: 0.25 + i * 0.3 }}
              >
                {clue}
              </m.span>
              <Puppet seed={id} pose={vote === id ? "flagra" : "base"} eager sizes="(min-width: 64rem) 208px, 160px" />
            </button>
          </li>
        ))}
      </ul>
      <Counter>
        <Urn dropKey={vote} />
      </Counter>
    </Frame>
  );
}

function Urn({ dropKey }: { dropKey: string | null }) {
  return (
    <div aria-hidden className="absolute bottom-3 left-1/2 w-18 -translate-x-1/2 sm:w-22">
      <AnimatePresence>
        {dropKey ? (
          <m.span
            key={dropKey}
            initial={{ y: -90, rotate: -24, opacity: 1 }}
            animate={{ y: 6, rotate: 4, opacity: [1, 1, 0] }}
            transition={{ duration: 0.5, ease: [0.5, 0, 0.9, 0.6] }}
            className="absolute left-1/2 top-0 -ml-3 h-9 w-6.5 rounded-[0.2rem] bg-paper"
          />
        ) : null}
      </AnimatePresence>
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img src="/art/props/urna.webp" alt="" width={512} height={512} className="relative w-full" />
    </div>
  );
}

/* 3. Question mode: the odd answer had an odd question. ------------------ */

const ANSWERS: { id: CastId; answer: string; question: string }[] = [
  { id: "capivara", answer: "Oito", question: "Quantas horas você dorme?" },
  { id: "tucano", answer: "Seis e olhe lá", question: "Quantas horas você dorme?" },
  { id: "filtro", answer: "Uns 40", question: "Quantas meias você tem?" },
];

function Question() {
  const [shown, setShown] = useState(false);
  return (
    <Frame
      title="Modo Pergunta"
      line={
        shown
          ? "O SUS recebeu outra pergunta, sabe disso e vai ter que explicar essa resposta."
          : "Todo mundo responde. Tem um papel estranho aí: vire para ver as perguntas."
      }
    >
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {ANSWERS.map(({ id, answer, question }, i) => (
          <li key={id} className="w-1/3 max-w-40 lg:max-w-52">
            <button
              type="button"
              aria-label={shown ? `Pergunta: ${question}` : `Resposta: ${answer}. Virar`}
              onClick={() => {
                playSfx("answerFlip");
                setShown((now) => !now);
              }}
              className="block w-full"
            >
              <m.span
                key={shown ? "question" : "answer"}
                initial={{ rotateY: 80, scale: 0.94 }}
                animate={{ rotateY: 0, scale: 1 }}
                transition={{ ...POP, delay: i * 0.09 }}
                className={cn(
                  "mx-auto grid h-22 w-[94%] place-items-center rounded-paper px-1.5 text-center leading-tight text-ink shadow-[0_0.15rem_0_rgb(26_15_18/0.5)]",
                  shown ? "bg-tungsten text-base font-semibold" : "display bg-paper text-2xl",
                )}
              >
                {shown ? question : answer}
              </m.span>
              <Puppet seed={id} pose={shown && id === "filtro" ? "flagra" : "base"} eager sizes="(min-width: 64rem) 208px, 160px" className="-mt-1" />
            </button>
          </li>
        ))}
      </ul>
      <Counter />
    </Frame>
  );
}

/* 4. Master mode: one person writes and pulls the strings. ---------------- */

function Master() {
  const [pulled, setPulled] = useState(false);
  return (
    <Frame
      title="Modo Mestre"
      line={
        pulled
          ? "Se o voto da mesa se dividir, ponto do mestre. Na próxima rodada, troca."
          : "Uma pessoa escreve as duas perguntas e escolhe a vítima. Puxe os fios."
      }
    >
      <button
        type="button"
        aria-pressed={pulled}
        aria-label="Puxar os fios"
        onClick={() => {
          playSfx("toggle");
          buzz(14);
          setPulled((now) => !now);
        }}
        className="absolute inset-0 block w-full"
      >
        <span className="absolute bottom-9 left-[6%] block w-[38%] max-w-44 lg:max-w-60">
          <Puppet seed="tamandua" sizes="176px" />
        </span>
        <span className="absolute bottom-9 right-[8%] block w-[40%] max-w-44 lg:max-w-60">
          <m.span
            className="block"
            initial={false}
            animate={{ y: pulled ? "3%" : "19%", rotate: pulled ? 3 : 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 11 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
            <img src="/art/props/cruzeta.webp" alt="" width={512} height={512} className="mx-auto -mb-[46%] w-[66%]" />
            <Puppet seed="coxinha" pose={pulled ? "flagra" : "base"} eager sizes="208px" />
          </m.span>
        </span>
        <Counter>
          <Tag className="left-[25%] bg-tungsten">Mestre</Tag>
          <Tag className="left-[72%] bg-sus">SUS</Tag>
        </Counter>
      </button>
    </Frame>
  );
}

/* 5. Drawing mode: one stroke each, and one of them makes no sense. -------- */

const [WALLS, YOU, PIGEON] = ["caramelo", "you", "pombo"] as PlayerId[];
const PENS = [WALLS, YOU, PIGEON];
const HOUSE: Point[] = [[300, 500], [300, 850], [512, 850], [724, 850], [724, 500]];
/** For whoever taps, or has no pointer to draw with. */
const ROOF: Point[] = [[220, 520], [512, 210], [804, 520]];
/** A pig's tail, curling out of the wall. */
const TAIL = inkPath(
  Array.from({ length: 25 }, (_, step): Point => {
    const turn = (step / 24) * Math.PI * 2.6;
    return [728 + step * 6 + 58 * Math.sin(turn), 800 - step * 8 + 58 * (Math.cos(turn) - 1)];
  }),
);
/** Shorter than this was a tap, not a stroke. */
const A_STROKE = 60;

function Drawing() {
  const calm = useReducedMotion();
  const [points, setPoints] = useState<Point[]>([]);
  const [turn, setTurn] = useState<"mine" | "pigeon" | "over">("mine");
  const pen = useRef<OpenStroke | null>(null);
  const isPigeonsTurn = turn === "pigeon";

  const strokes = useMemo<Stroke[]>(() => {
    const house = { playerId: WALLS, ink: encodeInk(HOUSE), lap: 1 };
    return turn === "mine" ? [house] : [house, { playerId: YOU, ink: encodeInk(tidyInk(points)), lap: 1 }];
  }, [points, turn]);

  const drawTo = (event: PointerEvent<HTMLElement>) => {
    if (!pen.current) return;
    pull(pen.current, toGrid(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()));
    setPoints([...pen.current.points]);
  };
  const handIn = (stroke: Point[]) => {
    playSfx("ready");
    buzz(14);
    setPoints(stroke);
    setTurn("pigeon");
  };

  return (
    <Frame
      title="Modo Desenho"
      line={
        turn === "mine"
          ? "O tema é casa, e falta o telhado. Faça um traço no papel."
          : isPigeonsTurn
            ? "Boa! Um traço por vez. Agora é o pombo."
            : "Rabo? Numa casa? Quem não sabe o tema desenha no chute."
      }
    >
      {turn === "over" ? <GreenGlow /> : null}
      <button
        type="button"
        aria-label={turn === "mine" ? "Desenhar o telhado" : "Desenhar outra vez"}
        aria-disabled={isPigeonsTurn}
        onPointerDown={(event) => {
          if (isPigeonsTurn) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pen.current = { points: [], used: 0 };
          setTurn("mine");
          drawTo(event);
        }}
        onPointerMove={drawTo}
        onPointerCancel={() => {
          pen.current = null;
          setPoints([]);
        }}
        onPointerUp={() => {
          const drawn = pen.current;
          pen.current = null;
          if (drawn && drawn.used > A_STROKE) handIn(drawn.points);
        }}
        // Only a tap or the keyboard gets here with the turn still open.
        onClick={() => {
          if (!isPigeonsTurn) handIn(ROOF);
        }}
        className="absolute left-1/2 top-3 block aspect-square h-[calc(100%-3.75rem)] -translate-x-1/2 cursor-crosshair touch-none select-none rounded-paper"
      >
        <Paper strokes={strokes} palette={PENS} label="Uma casa sendo desenhada" className="size-full">
          <svg aria-hidden viewBox={`0 0 ${INK.grid} ${INK.grid}`} className="absolute inset-0 size-full">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={PEN_WIDTH}>
              {turn === "mine" ? <path d={inkPath(points)} stroke={penOf(PENS, YOU)} /> : null}
              {turn !== "mine" ? (
                <m.path
                  d={TAIL}
                  stroke={penOf(PENS, PIGEON)}
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={
                    calm
                      ? { duration: 0, delay: 0.7 }
                      : { pathLength: { delay: 0.75, duration: 0.9, ease: "easeInOut" }, opacity: { delay: 0.75, duration: 0.01 } }
                  }
                  onAnimationComplete={() => {
                    playSfx("guessRight");
                    buzz([20, 40, 60]);
                    setTurn("over");
                  }}
                />
              ) : null}
            </g>
          </svg>
        </Paper>
      </button>
      <span className="pointer-events-none absolute bottom-9 left-0 block w-[28%] max-w-44 lg:max-w-56">
        <Puppet seed="caramelo" eager sizes="(min-width: 64rem) 224px, 176px" />
      </span>
      <m.span
        className="pointer-events-none absolute bottom-9 right-0 block w-[28%] max-w-44 lg:max-w-56"
        initial={false}
        animate={{ x: isPigeonsTurn ? "-10%" : "0%", rotate: isPigeonsTurn ? -7 : 0 }}
        transition={POP}
      >
        <Puppet seed="pombo" pose={turn === "over" ? "flagra" : "base"} eager sizes="(min-width: 64rem) 224px, 176px" />
      </m.span>
      <Counter />
    </Frame>
  );
}

/* 6. Sister words: the odd one out may be you, and you are the last to know. */

const SISTERS: { id: CastId; word: string; clue: string | null }[] = [
  { id: "cafezinho", word: "Praia", clue: "Vai de sunga" },
  { id: "capivara", word: "Piscina", clue: null },
  { id: "brigadeiro", word: "Praia", clue: "Cadê a boia?" },
];

function Sisters() {
  const [step, setStep] = useState<"closed" | "mine" | "table" | "over">("closed");
  const isMineOpen = step !== "closed";
  const isTableOpen = step === "table" || step === "over";
  const isOver = step === "over";

  return (
    <Frame
      title="Modo Irmãs"
      line={
        isOver
          ? "Era você! Piscina é irmã de Praia, e o SUS só descobre no veredito."
          : isTableOpen
            ? "Praia. E Praia. Peraí..."
            : isMineOpen
              ? "As pistas batem com Piscina. Tudo certo, né? Abra os da mesa."
              : "Um envelope para cada um. O do meio é o seu: toque para abrir."
      }
    >
      {isOver ? <GreenGlow /> : null}
      <button
        type="button"
        aria-label={isMineOpen ? "Abrir os envelopes da mesa" : "Abrir o seu envelope"}
        aria-disabled={isTableOpen}
        onClick={() => {
          if (isTableOpen) return;
          playSfx("envelopeOpen");
          buzz(12);
          setStep(isMineOpen ? "table" : "mine");
        }}
        className="absolute inset-0 flex w-full items-end justify-center gap-1 px-2"
      >
        {SISTERS.map(({ id, word, clue }, i) => {
          const isMine = clue === null;
          const isOpen = isMine ? isMineOpen : isTableOpen;
          return (
            <span key={id} className="relative block w-1/3 max-w-40 lg:max-w-52">
              {isMine ? (
                <Said key={isOver ? "over" : "you"} className={isOver ? "bg-sus" : "bg-tungsten"}>
                  {isOver ? "Ué, era eu?" : "Você"}
                </Said>
              ) : isMineOpen ? (
                <Said className="bg-paper" delay={0.35 + i * 0.2}>
                  {clue}
                </Said>
              ) : null}
              <Puppet
                seed={id}
                pose={isMine && isOver ? "flagra" : "base"}
                eager
                sizes="(min-width: 64rem) 208px, 160px"
                className="mb-13 sm:mb-16 lg:mb-21"
              />
              <span className="absolute inset-x-0 bottom-0 block h-28 sm:h-32 lg:h-40">
                <m.span
                  className={cn(
                    "absolute inset-x-[6%] bottom-3 block rounded-paper px-1 pb-10 pt-1.5 text-center text-ink lg:pb-18",
                    isMine && isOver ? "bg-sus" : "bg-paper",
                  )}
                  initial={false}
                  animate={{ y: isOpen ? "-12%" : "35%", opacity: isOpen ? 1 : 0, rotate: isOpen ? -2 : 0 }}
                  transition={{ ...POP, delay: isTableOpen ? i * 0.3 : 0 }}
                  onAnimationComplete={() => {
                    // The last word of the table is up: now it sinks in.
                    if (step !== "table" || i !== SISTERS.length - 1) return;
                    playSfx("guessRight");
                    buzz([20, 40, 60]);
                    setStep("over");
                  }}
                >
                  <span className="display block whitespace-nowrap text-[clamp(1.05rem,5vw,1.25rem)] sm:text-2xl lg:text-3xl">{word}</span>
                </m.span>
                <Envelope open={isOpen} className="absolute inset-x-[2%] bottom-1 w-[96%]" />
              </span>
            </span>
          );
        })}
      </button>
    </Frame>
  );
}

/* 7. From 0 to 10: every example has a place on the ruler, and one is way off. */

const FOOD = { topic: "Comida", low: "horrível", high: "perfeita" };
const NUMBER = 7;
const EXAMPLES: { id: CastId; example: string; worth: number; line: string }[] = [
  { id: "onca", example: "Coxinha de rodoviária", worth: 7, line: "Coxinha de rodoviária? Um 7 honesto. Essa aí sabe o número." },
  { id: "tamandua", example: "Chuchu sem sal", worth: 1, line: "Chuchu sem sal valendo 7? Quem não sabe o número chuta longe." },
  { id: "tucano", example: "Pastel de feira", worth: 8, line: "Pastel de feira está mais para 8. Dá briga, mas passa." },
];
const isFar = (worth: number) => Math.abs(worth - NUMBER) > 1;

function ZeroToTen() {
  const [weighed, setWeighed] = useState<CastId | null>(null);
  /** The needle has stopped on it. */
  const [landed, setLanded] = useState<CastId[]>([]);
  const last = EXAMPLES.find(({ id }) => id === weighed);
  const isThere = last && landed.includes(last.id);
  const isOver = EXAMPLES.some(({ id, worth }) => isFar(worth) && landed.includes(id));

  return (
    <Frame
      title="Modo De 0 a 10"
      line={
        isThere
          ? last.line
          : last
            ? "Vale quanto, hein?"
            : "O número é 7, e só o SUS não sabe. Toque nos exemplos."
      }
    >
      {isOver ? <GreenGlow /> : null}
      <div
        role="img"
        aria-label={`${sayScale(FOOD)}. O número é ${NUMBER}.`}
        className="absolute inset-x-3 top-2 mx-auto max-w-md lg:top-3 lg:max-w-lg"
      >
        <div className="felt felt-velvet px-3 pb-2 pt-1 text-paper [--radius-felt:0.8rem] lg:px-5">
          <Ruler
            mark={NUMBER}
            above={
              <m.span
                className="absolute inset-0 grid justify-items-center"
                initial={false}
                animate={{ x: shiftTo(last?.worth ?? 0), opacity: last ? 1 : 0 }}
                transition={{ x: { type: "spring", duration: 0.9, bounce: 0.35 }, opacity: { duration: 0.15 } }}
                onAnimationComplete={() => {
                  if (!last || isThere) return;
                  playSfx(isFar(last.worth) ? "guessRight" : "ballotDrop");
                  buzz(isFar(last.worth) ? [20, 40, 60] : 14);
                  setLanded((list) => [...list, last.id]);
                }}
              >
                <Needle tone={isThere && isFar(last.worth) ? "sus" : "truth"} />
              </m.span>
            }
          />
          <span className="mt-1.5 flex justify-between font-semibold leading-[1.1]">
            <span>{FOOD.low}</span>
            <span className="display text-xl leading-none lg:text-2xl">{FOOD.topic}</span>
            <span>{FOOD.high}</span>
          </span>
        </div>
      </div>
      <Counter />
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {EXAMPLES.map(({ id, example, worth }, i) => (
          <li key={id} className="w-1/3 max-w-36 sm:max-w-40 lg:max-w-46">
            <button
              type="button"
              aria-label={`Medir o exemplo: ${example}`}
              aria-pressed={weighed === id}
              onClick={() => {
                playSfx("tap");
                setWeighed(id);
              }}
              className="relative block w-full"
            >
              <Puppet
                seed={id}
                pose={isFar(worth) && landed.includes(id) ? "flagra" : "base"}
                eager
                sizes="(min-width: 64rem) 208px, 160px"
              />
              {/* Held in front of the chest: the ruler needs the room above the heads. */}
              <span className="absolute inset-x-0 -bottom-7 z-1 flex justify-center">
                <m.span
                  className={cn(
                    "display grid min-h-15 w-[96%] place-items-center text-balance rounded-paper px-1.5 py-1.5 text-center text-lg leading-tight text-ink shadow-[0_0.15rem_0_rgb(26_15_18/0.6)] lg:text-xl",
                    isFar(worth) && landed.includes(id) ? "bg-sus" : weighed === id ? "bg-tungsten" : "bg-paper",
                  )}
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
                  transition={{ ...POP, delay: 0.2 + i * 0.15 }}
                >
                  {example}
                </m.span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/* 8. Letter and lives: the worst answer puts a bulb out, and the last one lit wins. */

const SNACK = { letter: "P", theme: "Melhor lanche da madrugada" };
const SNACKS: { id: CastId; answer: string; won: string }[] = [
  { id: "capivara", answer: "Pastel", won: "Pastel, né? Difícil discutir." },
  { id: "pombo", answer: "Pepino", won: "Com pepino! Isso é que é lábia." },
  { id: "botijao", answer: "Pizza fria", won: "Pizza fria tem torcida." },
];

function LastBulb() {
  /** Whoever the visitor has put out, in order. */
  const [out, setOut] = useState<CastId[]>([]);
  const winner = out.length === SNACKS.length - 1 ? SNACKS.find(({ id }) => !out.includes(id)) : undefined;

  return (
    <Frame
      title="Modo Lanterna"
      line={
        winner
          ? `A última lâmpada acesa ganha a noite. ${winner.won}`
          : out.length
            ? "Apagou. Sem lâmpada, a pessoa vai para o júri. E agora, qual é o pior?"
            : "Todo mundo na última vida. Toque no pior lanche com P."
      }
    >
      <div className="absolute inset-x-3 top-2 mx-auto max-w-md lg:top-4 lg:max-w-lg">
        <PromptSign prompt={SNACK} slim />
      </div>
      <m.span
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(70%_90%_at_50%_110%,rgb(255_183_50/0.5),transparent)]"
        initial={false}
        animate={{ opacity: winner ? 1 : 0 }}
        transition={{ duration: 0.5 }}
      />
      <Counter />
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {SNACKS.map(({ id, answer }, i) => {
          const isOut = out.includes(id);
          return (
            <li key={id} className="w-1/3 max-w-32 sm:max-w-36 lg:max-w-[min(11.5rem,18dvh)]">
              <button
                type="button"
                aria-label={winner ? "Acender tudo de novo" : isOut ? `${answer}, no júri` : `O pior é: ${answer}`}
                aria-disabled={isOut && !winner}
                onClick={() => {
                  if (winner) {
                    playSfx("toggle");
                    return setOut([]);
                  }
                  if (isOut) return;
                  playSfx("bulbPop");
                  buzz([20, 40, 60]);
                  if (out.length === SNACKS.length - 2) playSfx("winSting", { delay: 0.5 });
                  setOut([...out, id]);
                }}
                className="relative block w-full"
              >
                <span className="mb-1 flex justify-center text-xl lg:mb-2 lg:text-2xl">
                  <Bulbs left={isOut ? 0 : 1} total={3} popping={isOut} />
                </span>
                <m.span
                  className={cn("block transition-[filter] duration-500", isOut && "brightness-50 saturate-75")}
                  initial={false}
                  animate={{ y: isOut ? "6%" : "0%" }}
                  transition={POP}
                >
                  <Puppet seed={id} pose={isOut ? "flagra" : "base"} eager sizes="(min-width: 64rem) 184px, 144px" />
                </m.span>
                <span className="absolute inset-x-0 -bottom-7 z-1 flex justify-center">
                  <m.span
                    className={cn(
                      "display grid min-h-13 w-[96%] place-items-center rounded-paper px-1.5 py-1 text-center text-xl leading-tight text-ink shadow-[0_0.15rem_0_rgb(26_15_18/0.6)] lg:text-2xl",
                      isOut ? "bg-paper-deep" : winner ? "bg-tungsten" : "bg-paper",
                    )}
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
                    transition={{ ...POP, delay: 0.2 + i * 0.15 }}
                  >
                    {isOut ? "Júri" : answer}
                  </m.span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/* 9. At night somebody vanishes, and by day the table votes. -------------- */

const NEIGHBOURS: { id: CastId; name: string; house: number }[] = [
  { id: "caramelo", name: "Caramelo", house: 0 },
  { id: "boto", name: "Boto", house: 1 },
  { id: "abacaxi", name: "Abacaxi", house: 4 },
];

function SleepingTown() {
  const [lost, setLost] = useState<(typeof NEIGHBOURS)[number] | null>(null);
  const [out, setOut] = useState<(typeof NEIGHBOURS)[number] | null>(null);
  const [scares, setScares] = useState(0);
  const still = useReducedMotion();

  const touch = (one: (typeof NEIGHBOURS)[number]) => {
    if (out) {
      playSfx("nightFall");
      setLost(null);
      setOut(null);
      return;
    }
    buzz(20);
    if (!lost) {
      playSfx("sunUp");
      return setLost(one);
    }
    if (one === lost) {
      playSfx("haunt");
      return setScares(scares + 1);
    }
    playSfx("ballotDrop");
    setOut(one);
  };

  return (
    <Frame
      title="Modo Cidade dorme"
      line={
        out
          ? `${out.name} saiu no voto. Era assassino? Só no final se descobre.`
          : lost
            ? scares > 0
              ? "Fantasma vê tudo, assombra e não conta nada. Agora vote em quem sai."
              : `${lost.name} sumiu e virou fantasma. Toque nele ou vote em quem sai.`
            : "De noite, todo mundo marca uma casa. O assassino é você: quem some?"
      }
    >
      <span className="absolute inset-0 bg-[linear-gradient(#0b1022,#1c2a4a)]" />
      <m.span aria-hidden className="absolute inset-0 bg-[linear-gradient(#b8503c,#e8a765)]" initial={false} animate={{ opacity: lost ? 1 : 0 }} transition={{ duration: 0.6 }} />
      {(["lua", "sol"] as const).map((light) => (
        <m.span
          key={light}
          aria-hidden
          className="absolute left-1/2 top-3 w-20 lg:w-28"
          initial={false}
          animate={{ y: (light === "sol") === (lost !== null) ? 0 : "-140%", x: "-50%" }}
          transition={{ type: "spring", stiffness: 120, damping: 17 }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
          <img src={`/art/city/${light}.webp`} alt="" width={360} height={360} className="block w-full" />
        </m.span>
      ))}
      <m.ul
        key={scares}
        className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-2 px-3"
        initial={false}
        animate={scares > 0 && !still ? { rotate: [0, -1.6, 1.4, -0.8, 0], y: [0, -7, 0, -3, 0] } : undefined}
        transition={{ duration: 0.6 }}
      >
        {NEIGHBOURS.map((one) => {
          const isGone = one === lost || one === out;
          return (
            <li key={one.id} className="w-1/3 max-w-32 lg:max-w-[min(11rem,20dvh)]">
              <button
                type="button"
                aria-label={out ? "Começar outra noite" : !lost ? `${one.name} some` : one === lost ? `Assombrar com ${one.name}` : `Votar em ${one.name}`}
                onClick={() => touch(one)}
                className="relative block w-full transition-transform duration-200 ease-pop active:scale-95"
              >
                <span className={cn("block transition-[filter] duration-500", isGone && "brightness-40 grayscale-60")}>
                  <HouseArt index={one.house} />
                </span>
                <span
                  aria-hidden
                  className={cn("absolute left-[28.6%] top-[49.2%] h-[31%] w-[42.8%] transition-opacity duration-500", cityCss.lamp, isGone && "opacity-0")}
                />
                <m.span
                  className="absolute bottom-[16%] left-[21%] block w-[58%]"
                  initial={false}
                  animate={one === out ? { y: "-20%", x: "130%", opacity: 0 } : one === lost ? { y: "-62%", x: 0, opacity: 1 } : { y: 0, x: 0, opacity: 1 }}
                  transition={POP}
                >
                  <span className={cn("block", one === lost && castCss.ghost)}>
                    <Puppet seed={one.id} pose={one === lost && scares > 0 ? "flagra" : "base"} eager sizes="110px" />
                  </span>
                </m.span>
                <span className="absolute inset-x-0 bottom-[3%] flex justify-center">
                  <span className={cn("rounded-paper bg-paper px-2 py-0.5 text-base font-bold leading-tight text-ink", isGone && "bg-paper-deep")}>{one.name}</span>
                </span>
              </button>
            </li>
          );
        })}
      </m.ul>
      <Counter />
    </Frame>
  );
}

/* 8. Doubles: the same questions for everybody, and one answer from another life. */

const DOUBLES: { id: CastId; name: string; answers: [string, string] }[] = [
  { id: "coxinha", name: "Drácula", answers: ["De noite", "Alho"] },
  { id: "filtro", name: "Drácula", answers: ["Só de noite", "Espelho"] },
  { id: "caramelo", name: "Lobisomem", answers: ["De noite, né", "Pulga"] },
];
const QUIZ = ["Que horas sai de casa?", "O que te tira do sério?"];
const DOUBLE: CastId = "caramelo";

function Doubles() {
  const [asked, setAsked] = useState<number[]>([]);
  const [picked, setPicked] = useState<CastId | null>(null);
  const now = asked.at(-1);
  const canPick = asked.length === QUIZ.length;
  const isOver = picked === DOUBLE;

  return (
    <Frame
      title="Modo Sósia"
      line={
        isOver
          ? "Lobisomem! Ele jurava que a mesa toda também era."
          : picked
            ? "Drácula, igual à mesa. Tenta outra vez."
            : canPick
              ? "Alho, espelho e... pulga? Toque em quem destoou."
              : asked.length
                ? "Tudo igual, por enquanto. Faça a outra pergunta."
                : "Cada um tirou um nome, e um deles é diferente. Toque numa pergunta."
      }
    >
      {isOver ? <GreenGlow /> : null}
      <div className="absolute inset-x-3 top-3 z-1 mx-auto flex max-w-lg gap-2">
        {QUIZ.map((question, i) => (
          <button
            key={question}
            type="button"
            aria-pressed={now === i}
            onClick={() => {
              playSfx("answerFlip");
              buzz(12);
              setAsked((list) => [...list.filter((one) => one !== i), i]);
            }}
            className={cn(
              "display min-h-14 flex-1 rounded-paper px-2 py-1.5 text-lg leading-none text-balance shadow-[0_0.15rem_0_rgb(26_15_18/0.6)] transition-[background-color,transform] duration-200 active:scale-95 sm:text-xl",
              now === i ? "bg-velvet text-paper" : "bg-tungsten text-ink",
            )}
          >
            {question}
          </button>
        ))}
      </div>
      <ul className="absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 px-2">
        {DOUBLES.map(({ id, name, answers }, i) => {
          const isShown = isOver || picked === id;
          return (
            <li key={id} className="w-1/3 max-w-36 lg:max-w-[min(11rem,20dvh)]">
              <button
                type="button"
                aria-label={now === undefined ? `Boneco ${i + 1}` : `Suspeitar de quem respondeu: ${answers[now]}`}
                aria-disabled={!canPick}
                onClick={() => {
                  if (!canPick || isOver) return;
                  playSfx(id === DOUBLE ? "guessRight" : "ballotDrop");
                  buzz(id === DOUBLE ? [20, 40, 60] : 14);
                  setPicked(id);
                }}
                className="relative block w-full"
              >
                {now !== undefined ? (
                  <Said key={now} className={isOver && id === DOUBLE ? "bg-sus" : "bg-paper"} delay={0.15 + i * 0.25}>
                    {answers[now]}
                  </Said>
                ) : null}
                <Puppet seed={id} pose={isOver && id === DOUBLE ? "flagra" : "base"} eager sizes="(min-width: 64rem) 208px, 160px" />
                <span className="absolute inset-x-0 -bottom-7 z-1 flex justify-center">
                  <m.span
                    className={cn(
                      "display rounded-paper px-2 py-1.5 text-lg leading-none text-ink shadow-[0_0.15rem_0_rgb(26_15_18/0.6)] sm:text-xl",
                      id === DOUBLE ? "bg-sus" : "bg-paper",
                    )}
                    initial={false}
                    animate={{ scale: isShown ? 1 : 0, rotate: isShown ? [-2, 1.5, -1][i] : 0 }}
                    transition={{ ...POP, delay: isOver ? i * 0.12 : 0 }}
                  >
                    {isShown ? name : null}
                  </m.span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Counter />
    </Frame>
  );
}

/** Paper over a puppet's head. Out of the flow, so nobody moves when it lands. */
function Said({ children, className, delay = 0 }: { children: ReactNode; className: string; delay?: number }) {
  return (
    <span className="absolute inset-x-0 bottom-full mb-1.5 flex justify-center">
      <m.span
        className={cn(
          "block rounded-paper px-2.5 py-1.5 text-base font-semibold leading-tight text-ink shadow-[0_0.12rem_0_rgb(26_15_18/0.5)]",
          className,
        )}
        initial={{ scale: 0, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ ...POP, delay }}
      >
        {children}
      </m.span>
    </span>
  );
}

function Tag({ children, className }: { children: ReactNode; className: string }) {
  return (
    <span
      className={cn(
        "display absolute top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-2 rounded-paper px-3 py-1.5 text-xl text-ink shadow-[0_0.15rem_0_rgb(26_15_18/0.6)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Acid light from below. Only once the scene has said who it is. */
export function GreenGlow() {
  return (
    <m.span
      aria-hidden
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="absolute inset-0 bg-[radial-gradient(70%_90%_at_50%_110%,rgb(198_244_50/0.5),transparent)]"
    />
  );
}
