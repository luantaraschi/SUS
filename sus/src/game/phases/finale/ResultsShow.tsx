"use client";

import * as m from "motion/react-m";
import { useEffect, useRef, type ReactNode } from "react";
import type { ResultView, RoundOutcome } from "../../../../convex/game/types";
import { duck, playSfx, say, setMusic } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, Puppet, stage, type Light } from "@/stage";
import { useRound } from "../../GameProvider";
import { capitalize, modeInfo, type ModeInfo } from "../../modes";
import { Actor, Strings, SusGlow } from "./Actor";
import { CutLetters } from "./CutLetters";
import { Exhibit, exhibitTimes } from "./Exhibit";
import { OrdersRecap } from "./OrdersRecap";
import { listNames, nameOf, someone } from "./people";
import { ReadyBar } from "./ReadyBar";
import { EXAMPLES_MS, ScaleReveal } from "./ScaleReveal";
import { Scoreboard } from "./Scoreboard";
import { useBooth } from "./useBooth";

const TITLES: Record<Exclude<RoundOutcome, "stolen">, string> = {
  caught: "A mesa pegou!",
  escaped: "O SUS escapou!",
  tied: "Empatou, escapou!",
  silent: "Ninguém votou!",
  dropped: "Uma vida a menos",
  spared: "Todo mundo salvo",
  cityWon: "A cidade venceu!",
  killersWon: "Os assassinos venceram!",
  void: "Rodada anulada",
};
const LIGHTS: Record<RoundOutcome, Light> = {
  caught: "party",
  stolen: "sus",
  escaped: "sus",
  tied: "sus",
  silent: "sus",
  dropped: "suspense",
  spared: "warm",
  cityWon: "party",
  killersWon: "sus",
  void: "warm",
};

/** Matches the closing hit of drumroll.mp3. */
const GUESS_MS = 2420;
const WHO_MS = 1900;
const ROPE_SNAP_MS = 620;
/** The word of the table is read alone before its sister shows up. */
const SISTER_MS = 1100;
/** Leaves the end of the stage in view, so it is clear that it is still there. */
const PEEK_PX = 28;

/**
 * Answers in the order people ask: who was it, what was it, who voted for whom,
 * who scored. The first two own the stage; the board comes up by itself after.
 */
export function ResultsShow({ result, startedAt }: { result: ResultView; startedAt: number }) {
  const game = useRound();
  const { round } = game;
  const { outcome, guess } = result;
  // A caught impostor is old news. One who got away still has to be unmasked.
  const isUnmasking = outcome === "escaped" || outcome === "tied" || outcome === "silent";
  const isQuestion = result.questionMain !== null;
  const sister = sisterOf(result, modeInfo(game.room.modeId));
  const hasSister = sister !== null;
  const scale = result.word === null ? null : round.scale;
  const topScore = Math.max(0, ...game.players.map((player) => pointsOf(result, player.id)));

  const answerAt = guess ? GUESS_MS : isUnmasking ? WHO_MS : 0;
  const secretAt = answerAt + (outcome === "void" ? 300 : 1300);
  const drawing = result.word !== null && round.drawing?.strokes.length ? round.drawing : null;
  const exhibit = drawing && exhibitTimes(drawing, secretAt);
  // With a guess on the ruler, the needle is what answers it.
  const sweepAt = guess ? 0 : secretAt;
  const landAt = sweepAt + GUESS_MS;
  const boardAt = exhibit ? exhibit.markAt + 2800 : scale ? landAt + 5200 : secretAt + (isQuestion ? 5600 : hasSister ? 5000 : round.orders ? 4600 : 2900);
  const climbAt = boardAt + 900;
  const step = useTimeline(startedAt, [answerAt, secretAt, boardAt, climbAt + topScore * 190 + 450]);
  // Nobody is asked to move on before the payoff.
  const payoffAt = exhibit?.markAt ?? (scale ? landAt : hasSister ? secretAt + SISTER_MS : secretAt);
  const isPaidOff = useTimeline(startedAt, [payoffAt]) > 0;
  const [isAnswered, hasSecret, hasBoard, isCounted] = [step > 0, step > 1, step > 2, step > 3];

  useBeats(startedAt, [
    { at: 0, run: () => guess && playSfx("drumroll") },
    { at: Math.max(0, answerAt - ROPE_SNAP_MS), run: () => isUnmasking && playSfx("revealSus") },
    {
      at: answerAt,
      run: () => {
        if (guess) {
          playSfx(guess.correct ? "guessRight" : "guessWrong");
          say(guess.correct ? (modeInfo(game.room.modeId).lines?.stolen ?? "stolen") : "failed");
        }
        if (outcome === "caught") {
          playSfx("applause");
          stage.burst("confetti", { amount: 90, y: window.innerHeight * 0.2 });
          buzz(60);
        } else if (outcome !== "void") {
          stage.shake();
          buzz([70, 40, 160]);
        }
      },
    },
    {
      at: answerAt + 700,
      run: () => {
        if (outcome === "caught" || outcome === "void") return;
        playSfx("laugh");
        if (outcome === "escaped") say("escaped");
      },
    },
    { at: secretAt, run: () => !(scale && guess) && playSfx("answerFlip") },
    {
      at: sweepAt,
      run: () => {
        if (!scale || guess) return;
        duck(GUESS_MS);
        playSfx("drumroll");
      },
    },
    {
      at: landAt,
      run: () => {
        if (!scale || guess) return;
        playSfx("ballotReveal");
        stage.shake();
        buzz([30, 40, 60]);
      },
    },
    {
      at: secretAt + SISTER_MS,
      run: () => {
        if (!hasSister) return;
        playSfx("ballotReveal");
        stage.shake();
        buzz([30, 40, 60]);
      },
    },
    { at: climbAt, run: () => topScore > 0 && playSfx("clue") },
  ]);

  const scene = hasBoard ? "board" : isAnswered ? "answer" : "setup";
  useBooth(scene, () => {
    if (scene === "setup") {
      setMusic(null);
      stage.light("suspense");
      stage.camera("close");
      return;
    }
    setMusic("lobby");
    stage.camera("wide");
    stage.light(scene === "answer" || outcome === "caught" ? LIGHTS[outcome] : "warm");
  });

  // Phones show one thing at a time: slide down to the board, unless a finger
  // is already driving.
  const scroller = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const act = useRef<HTMLDivElement>(null);
  const isDriven = useRef(false);
  useEffect(() => {
    if (!hasBoard || isDriven.current) return;
    const box = scroller.current;
    if (!box || !board.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (window.innerWidth < 1024) box.scrollTo({ top: board.current.offsetTop - PEEK_PX, behavior: calm ? "auto" : "smooth" });
  }, [hasBoard]);
  // The examples hang under the ruler, which on a small phone is under the fold.
  const hasExamples = useTimeline(startedAt, [landAt + EXAMPLES_MS]) > 0 && scale !== null;
  useEffect(() => {
    const box = scroller.current;
    if (!hasExamples || hasBoard || isDriven.current || !box || !act.current || window.innerWidth >= 1024) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { offsetTop, offsetHeight } = act.current;
    box.scrollTo({ top: offsetTop + offsetHeight - box.clientHeight, behavior: calm ? "auto" : "smooth" });
  }, [hasExamples, hasBoard]);
  const drive = () => {
    isDriven.current = true;
  };

  return (
    <div className="flex h-full flex-col">
      <m.div
        ref={scroller}
        layoutScroll
        onPointerDown={drive}
        onWheel={drive}
        onKeyDown={drive}
        className={cn(
          "no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain",
          // What scrolls away goes into the dark, not under a hard edge.
          hasBoard && "max-lg:mask-[linear-gradient(transparent,#000_2.5rem)]",
        )}
      >
        <div className="mx-auto min-h-full max-w-2xl px-4 pb-6 lg:grid lg:max-w-7xl lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pl-10 lg:pr-18">
          <div
            ref={act}
            className={cn(
              "flex flex-col items-center justify-center-safe gap-3 py-2 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-13rem)]",
              "min-h-[calc(100dvh-13rem)] transition-transform duration-900 ease-stage",
              // Lying down, who it was and what it was stand side by side.
              "short:grid short:min-h-[calc(100dvh-12rem)] short:grid-cols-2 short:items-center short:gap-5 short:py-0",
              !hasBoard && "lg:translate-x-[calc(50%+1rem)]",
              drawing && EXHIBITION,
              // The cord of examples slides inside its column instead of stretching it.
              scale && "min-w-0 lg:gap-2",
              // Five long orders are taller than a laptop: they scroll along with the board.
              round.orders && round.orders.told.length > 3 && "lg:static lg:max-h-none",
            )}
          >
            <Unmasking result={result} isAnswered={isAnswered} isUnmasking={isUnmasking} hasExhibit={drawing !== null} hasRuler={scale !== null} sister={sister} />
            {drawing && exhibit ? (
              <Exhibit
                drawing={drawing}
                impostorIds={result.impostorIds}
                startedAt={startedAt}
                {...exhibit}
                isShown={hasSecret}
                isEarly={guess !== null}
                caption={<Theme word={result.word ?? ""} />}
                aside={<Aside result={result} />}
                className="w-full [@media(min-height:44rem)]:max-lg:w-[min(100%,81dvh-26rem)] lg:w-[min(100%,100dvh-26.5rem)] lg:justify-self-center short:w-full"
              >
                {guess && !hasSecret ? (
                  <div className="absolute inset-0 grid place-items-center">
                    <Chute guess={guess} isAnswered={isAnswered} size={pastedSize(guess.text)} />
                  </div>
                ) : null}
              </Exhibit>
            ) : scale ? (
              <ScaleReveal result={result} scale={scale} startedAt={startedAt} sweepAt={sweepAt} sweepMs={GUESS_MS} isShown={hasSecret || guess !== null} />
            ) : (
              <Secret result={result} isAnswered={isAnswered} hasSecret={hasSecret} hasSister={isPaidOff} />
            )}
          </div>
          <m.div
            ref={board}
            initial={false}
            animate={hasBoard ? { opacity: 1, y: 0 } : { opacity: 0, y: 60 }}
            transition={{ type: "spring", stiffness: 170, damping: 25 }}
            aria-hidden={!hasBoard}
            className="lg:self-center"
          >
            <Scoreboard
              game={game}
              result={result}
              masterId={round.masterId}
              doneIds={round.gate.doneIds}
              counted={isCounted}
              startedAt={startedAt}
              climbAt={climbAt}
            />
          </m.div>
        </div>
      </m.div>
      <ReadyBar isLastRound={result.isLastRound} shown={isPaidOff} />
    </div>
  );
}

function pointsOf(result: ResultView, playerId: string) {
  return result.points.reduce((sum, entry) => (entry.playerId === playerId ? sum + entry.points : sum), 0);
}

/**
 * With a drawing on show the two acts stand side by side under the title,
 * except on a tall narrow screen, where there is room to stack them.
 */
const EXHIBITION =
  "grid grid-cols-[1fr_1.2fr] lg:grid-cols-[1fr_1.45fr] short:grid-cols-[1fr_1.3fr] content-center items-center gap-x-4 lg:gap-x-8 [@media(min-height:44rem)]:max-lg:flex";

/** One size for the whole act, so nothing moves when the impostor comes up. */
const CROWD = {
  1: "[--size:min(56vw,27dvh)] lg:[--size:min(24rem,38dvh)]",
  2: "[--size:min(41vw,23dvh)] lg:[--size:min(17rem,30dvh)]",
  3: "[--size:min(30vw,19dvh)] lg:[--size:min(13rem,24dvh)]",
} as const;

/** Half a row each, or less height than usual when stacked. */
const SHARED = {
  1: "[--size:min(40vw,19dvh)] lg:[--size:min(17rem,36dvh)]",
  2: "[--size:min(20vw,17dvh)] lg:[--size:min(8.4rem,28dvh)]",
  3: "[--size:min(13vw,14dvh)] lg:[--size:min(5.6rem,24dvh)]",
} as const;

/** Two cards have to fit below, and they are what everybody is waiting for. */
const TWINS = {
  1: "[--size:min(56vw,24dvh)] sm:[--size:27dvh] lg:[--size:min(18rem,25dvh)]",
  2: "[--size:min(41vw,19dvh)] lg:[--size:min(14rem,22dvh)]",
  3: "[--size:min(30vw,16dvh)] lg:[--size:min(11rem,18dvh)]",
} as const;
/** The ruler and the examples are a card and a half. */
const RULED = {
  1: "[--size:min(50vw,46dvh-12.5rem)] lg:[--size:min(16rem,62dvh-24rem)]",
  2: "[--size:min(40vw,46dvh-13rem)] lg:[--size:min(13rem,62dvh-24rem)]",
  3: "[--size:min(30vw,46dvh-13rem)] lg:[--size:min(11rem,62dvh-24rem)]",
} as const;
/** Stacked on phones, they take twice the height. */
const STACKED = "max-sm:[--size:min(30vw,15dvh)]";
/** Tall phones: the cards land one over the other, big enough for the whole table. */
const STAGGERED = "[@media(min-height:46rem)]:max-sm:[--size:min(56vw,46dvh-13.2rem)]";

function Unmasking({
  result,
  isAnswered,
  isUnmasking,
  hasExhibit,
  hasRuler,
  sister,
}: {
  result: ResultView;
  isAnswered: boolean;
  isUnmasking: boolean;
  hasExhibit: boolean;
  hasRuler: boolean;
  sister: string | null;
}) {
  const game = useRound();
  const { outcome, guess } = result;
  // Whoever was accused stands first.
  const ids = [...result.impostorIds].sort((left, right) => Number(right === result.accusedId) - Number(left === result.accusedId));
  const names = ids.map((id) => (id === game.me.id ? "Você" : nameOf(game, id)));
  const isVisible = isAnswered || !isUnmasking;
  const many = ids.length > 1;
  const verdict = `${listNames(names)} ${many ? "eram os SUS" : "era o SUS"}`;
  const title = guess && !isAnswered ? "Acertou?" : guess && outcome === "caught" ? "Errou! Deu mesa" : outcome === "stolen" ? `Roubou ${modeInfo(game.room.modeId).secret.the}!` : TITLES[outcome];
  // Two questions, an answer and an author, or a list of orders, have to fit below on a laptop.
  const hasOrders = game.round.orders !== null;
  const isDense = result.questionMain !== null || hasOrders;
  const isSmug = outcome !== "caught" && outcome !== "void";

  return (
    <div className={cn("flex w-full flex-col items-center", hasExhibit && "contents short:flex [@media(min-height:44rem)]:max-lg:flex")}>
      <h2
        key={title}
        className={cn(
          "display display-shadow whitespace-nowrap text-center sm:text-6xl",
          !isDense && !hasRuler && "lg:text-7xl",
          title.length > 13 ? "text-[min(2.7rem,10.6vw)]" : "text-5xl",
          "short:text-3xl",
          hasExhibit && "col-span-2",
        )}
      >
        {title}
      </h2>
      <div className="flex w-full min-w-0 flex-col items-center">
        <div className="relative mt-1 w-full">
          <SusGlow on={isVisible && outcome !== "void"} pool className="-inset-x-[20%] -bottom-1/3 -top-1/4" />
          {/* The plank hides the cut of the bust, so nobody shows before their cue. */}
          <div
            className={cn(
              "relative flex h-[calc(var(--size)*0.98)] items-end justify-center overflow-hidden px-1",
              (hasRuler ? RULED : sister === null ? CROWD : TWINS)[Math.min(3, ids.length || 1) as 1 | 2 | 3],
              sister !== null && (longestIn(`${result.word} ${sister}`) > SIDE_BY_SIDE ? STACKED : ids.length === 1 && STAGGERED),
              isDense && "lg:[--size:min(17rem,24dvh)]",
              hasOrders && "max-sm:[@media(max-height:44rem)]:[--size:15dvh] lg:[@media(max-height:46rem)]:[--size:18dvh]",
              "short:[--size:19dvh]",
              hasExhibit && SHARED[Math.min(3, ids.length || 1) as 1 | 2 | 3],
            )}
          >
            {isVisible
              ? ids.map((id, index) => {
                  const player = someone(game, id);
                  return (
                    <m.div
                      key={id}
                      initial={isUnmasking ? { y: "105%" } : false}
                      animate={{ y: 0 }}
                      transition={{ type: "spring", stiffness: 380, damping: 17, delay: index * 0.14 }}
                      className="-mb-[0.4rem] w-[var(--size)]"
                    >
                      {player ? (
                        <Actor player={player} eager pose={outcome === "caught" ? "flagra" : "base"} talking={isSmug && isAnswered} sizes="384px" />
                      ) : null}
                    </m.div>
                  );
                })
              : outcome === "void"
                ? null
                : // Somebody was on the end of these strings.
                  ids.map((id) => (
                    <div key={`strings-${id}`} className="animate-sway relative h-full w-[var(--size)] origin-top">
                      <Strings className="bottom-[36%]" />
                    </div>
                  ))}
          </div>
        </div>
        <m.p
          key={isVisible ? "who" : "wait"}
          initial={isUnmasking && isVisible ? { scale: 1.25, rotate: -4 } : false}
          animate={{ scale: 1, rotate: -1 }}
          transition={{ type: "spring", stiffness: 420, damping: 16 }}
          aria-live="polite"
          className={cn(
            "felt display relative z-1 w-[min(100%,34rem)] px-5 pb-3 pt-2.5 text-center text-balance",
            isVisible ? "felt-sus text-ink" : "felt-dark text-paper",
            verdict.length > 34 ? "text-2xl" : verdict.length > 19 ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl",
            "short:text-2xl",
            hasExhibit && "px-3 text-2xl sm:text-3xl [@media(max-height:43.99rem)]:max-sm:text-xl",
          )}
        >
          {isVisible ? verdict : many ? "E os SUS eram..." : "E o SUS era..."}
        </m.p>
      </div>
    </div>
  );
}

/** Letters a card half as wide as a phone can hold and still be read from afar. */
const SIDE_BY_SIDE = 13;
const longestIn = (text: string) => Math.max(...text.split(/\s+/).map((word) => word.length));
/** The same in ems of the display font, rounded up, so that no word is ever broken in two. */
const emsOf = (word: string) => Array.from(word).reduce((sum, letter) => sum + (/[mw]/.test(letter) ? 0.7 : /[ijl]/.test(letter) ? 0.25 : 0.51), 0);
const widestIn = (text: string) => Math.max(...text.split(/\s+/).map(emsOf));

/** The other word, in the modes where the SUS got one and took it for the real thing. */
function sisterOf({ word, hint }: ResultView, { susIsUnaware }: ModeInfo) {
  return susIsUnaware && word !== null ? hint : null;
}

/** On tall phones each card takes most of the width and leans on the other. */
const FIRST = "max-sm:px-2.5 [@media(min-height:46rem)]:max-sm:w-[84%] [@media(min-height:46rem)]:max-sm:pb-4 [@media(min-height:46rem)]:max-sm:pt-2";
const SECOND = `${FIRST} z-1 [@media(min-height:46rem)]:max-sm:-mt-1.5 [@media(min-height:46rem)]:max-sm:ml-auto`;

const DROP = { type: "spring", stiffness: 260, damping: 22 } as const;

function Secret({
  result,
  isAnswered,
  hasSecret,
  hasSister,
}: {
  result: ResultView;
  isAnswered: boolean;
  hasSecret: boolean;
  hasSister: boolean;
}) {
  const game = useRound();
  const sister = sisterOf(result, modeInfo(game.room.modeId));
  const { guess, word, questionMain, questionImpostor } = result;

  if (word !== null) {
    if (guess && !hasSecret) {
      return (
        <div className="relative grid min-h-32 w-full place-items-center py-3">
          <Chute guess={guess} isAnswered={isAnswered} />
        </div>
      );
    }
    if (sister !== null) return <Sisters result={result} word={word} sister={sister} hasWord={hasSecret} hasSister={hasSister} />;
    return (
      <m.div
        initial={false}
        animate={hasSecret ? { opacity: 1, y: 0, rotate: 0.8 } : { opacity: 0, y: -46, rotate: 6 }}
        transition={DROP}
        aria-hidden={!hasSecret}
        className="paper min-h-32 w-[min(100%,30rem)] px-5 pb-4 pt-3 text-center short:pb-2 short:pt-1.5"
      >
        <p className="text-lg font-medium leading-tight">{capitalize(modeInfo(game.room.modeId).secret.the)} era</p>
        <p
          className={cn(
            "display my-1 text-balance break-words text-tomato-deep",
            word.length > 22 ? "text-3xl" : word.length > 12 ? "text-4xl sm:text-5xl" : "text-5xl sm:text-6xl",
          )}
        >
          {word}
        </p>
        <Aside result={result} />
      </m.div>
    );
  }

  if (game.round.orders) return <OrdersRecap orders={game.round.orders} isShown={hasSecret} />;
  if (questionMain === null) return null;
  const isLong = Math.max(questionMain.length, questionImpostor?.length ?? 0) > 84;
  const replies = result.impostorIds.flatMap((id) => {
    const text = game.round.answers.find((entry) => entry.playerId === id)?.text;
    return text ? [{ id, name: id === game.me.id ? "Você" : nameOf(game, id), text }] : [];
  });

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className={cn("grid w-full max-w-2xl gap-3 sm:grid-cols-2", !isLong && "grid-cols-2", "short:grid-cols-1 short:gap-2")}>
        <Sheet on={hasSecret} tilt={-1.2} title="A mesa ouviu">
          {questionMain}
        </Sheet>
        <Sheet on={hasSecret} tilt={1.4} delay={0.55} title={<span className="bg-sus px-1.5">O SUS ouviu</span>}>
          {questionImpostor}
        </Sheet>
      </div>
      {replies.length > 0 ? (
        <m.p
          initial={false}
          animate={{ opacity: hasSecret ? 1 : 0 }}
          transition={{ duration: 0.4, delay: hasSecret ? 1.5 : 0 }}
          className="line-clamp-3 max-w-xl text-center text-lg leading-snug"
        >
          {replies.map(({ id, name, text }) => (
            <span key={id} className="mr-2">
              {name} respondeu <b className="font-bold text-sus">{text}</b>
            </span>
          ))}
        </m.p>
      ) : null}
      <Author result={result} on={hasSecret} />
    </div>
  );
}

/**
 * Two cards cut from the same paper, in the same size of ink. The table reads
 * its own word first; then the sister lands next to it and the night makes sense.
 */
function Sisters({
  result: { guess, impostorIds, outcome },
  word,
  sister,
  hasWord,
  hasSister,
}: {
  result: ResultView;
  word: string;
  sister: string;
  hasWord: boolean;
  hasSister: boolean;
}) {
  const game = useRound();
  const isMine = impostorIds.includes(game.me.id);
  const many = impostorIds.length > 1;
  const longest = longestIn(`${word} ${sister}`);
  const isStacked = longest > SIDE_BY_SIDE;
  const length = Math.max(word.length, sister.length);
  // A phrase takes two lines, so it gets less height for each.
  const ink = length > 12 ? "var(--ink) * 0.6" : "var(--ink)";
  const size = { fontSize: `min(${ink}, ${Math.min(34, 97 / widestIn(`${word} ${sister}`), 600 / length).toFixed(1)}cqw)` };
  const said = impostorIds.flatMap((id) => {
    const clues = game.round.clues.flatMap((clue) => (clue.playerId === id && clue.text ? [clue.text] : []));
    return clues.length > 0 ? [{ id, name: id === game.me.id ? "Você" : nameOf(game, id), clues }] : [];
  });
  // "Os SUS tinham" is the long one, and both labels shrink with it.
  const label = cn("whitespace-nowrap", many && "max-sm:text-xl");
  const card = (text: string) => (
    <span className="block [container-type:inline-size]">
      <span className="display block text-balance break-words py-0.5 leading-none text-tomato-deep" style={size}>
        {text}
      </span>
    </span>
  );

  return (
    <div className="flex w-full flex-col items-center gap-3 text-center short:gap-2 short:py-2">
      <div
        className={cn(
          "grid w-full max-w-xl grid-cols-2 gap-2.5 [--ink:3.5rem] sm:gap-4 sm:[--ink:4.75rem] lg:max-w-2xl",
          isStacked ? "max-sm:grid-cols-1 short:grid-cols-1" : "[@media(min-height:46rem)]:max-sm:block [@media(min-height:46rem)]:max-sm:[--ink:min(4.25rem,8dvh)]",
        )}
      >
        <Sheet on={hasWord} tilt={hasSister ? -2.8 : -1.2} className={isStacked ? undefined : FIRST} title={<span className={label}>A mesa tinha</span>}>
          {card(word)}
        </Sheet>
        <Sheet on={hasSister} tilt={1.8} isSlam className={isStacked ? undefined : SECOND} title={<span className={cn(label, "bg-sus px-1.5")}>{isMine ? "Você tinha" : many ? "Os SUS tinham" : "O SUS tinha"}</span>}>
          {card(sister)}
        </Sheet>
      </div>
      <div
        aria-hidden={!hasSister}
        className={cn("grid max-w-xl gap-0.5 text-balance text-lg leading-snug transition-opacity duration-400", hasSister ? "opacity-100 delay-700" : "opacity-0")}
      >
        {guess ? (
          <p>
            O chute foi <b className="font-bold">{guess.text}</b>
          </p>
        ) : null}
        {said.length > 0 ? (
          said.map(({ id, name, clues }) => (
            <p key={id} className="line-clamp-2">
              {name} disse <b className="font-bold text-sus">{listNames(clues)}</b>
            </p>
          ))
        ) : outcome === "void" || guess ? null : (
          <p>{many ? "E jogaram a rodada toda sem saber." : "E jogou a rodada toda sem saber."}</p>
        )}
      </div>
    </div>
  );
}

/** The guess, cut out of old magazines, and the stamp that lands on it. */
function Chute({ guess, isAnswered, size }: { guess: NonNullable<ResultView["guess"]>; isAnswered: boolean; size?: string }) {
  return (
    <>
      <CutLetters text={guess.text} size={size} className={size ? undefined : "short:text-3xl!"} />
      <p className="sr-only">Chute: {guess.text}</p>
      {isAnswered ? (
        <m.p
          initial={{ scale: 2.6, rotate: -22, opacity: 0 }}
          animate={{ scale: 1, rotate: -9, opacity: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 22 }}
          className={cn(
            "display absolute rounded-paper border-[0.4rem] bg-ink/85 px-5 pb-2 pt-1 text-[length:min(3.75rem,20cqw)] leading-none",
            guess.correct ? "border-sus text-sus" : "border-tomato text-blush",
          )}
        >
          {guess.correct ? "Acertou!" : "Errou!"}
        </m.p>
      ) : null}
    </>
  );
}

/** Letters for a guess glued on the sheet: in its width, and never breaking a word. */
function pastedSize(text: string) {
  const longest = longestIn(text);
  return `${Math.min(text.length > 18 ? 10 : 14, 100 / longest)}cqw`;
}

/** What the SUS made of it: the guess, or the little they were told. */
function Aside({ result: { guess, hint } }: { result: ResultView }) {
  if (guess) {
    return (
      <p className="text-base leading-snug">
        O chute foi <b className="font-bold">{guess.text}</b>
      </p>
    );
  }
  return hint ? (
    <p className="text-base leading-snug">
      Quem era SUS só sabia <b className="font-bold">{hint}</b>
    </p>
  ) : null;
}

/** The same words as the card, on a slip small enough to pin over the sheet. */
function Theme({ word }: { word: string }) {
  const game = useRound();
  return (
    <div className="paper px-4 pb-2 pt-1.5 text-center">
      <p className="text-base font-medium leading-tight">{capitalize(modeInfo(game.room.modeId).secret.the)} era</p>
      <p className={cn("display text-balance break-words text-tomato-deep", word.length > 14 ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl short:text-3xl")}>
        {word}
      </p>
    </div>
  );
}

function Sheet({
  on,
  tilt,
  delay = 0,
  isSlam = false,
  className,
  title,
  children,
}: {
  on: boolean;
  tilt: number;
  delay?: number;
  /** Thrown on the table instead of let fall. */
  isSlam?: boolean;
  className?: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <m.div
      initial={false}
      animate={on ? { opacity: 1, y: 0, scale: 1, rotate: tilt } : { opacity: 0, y: -46, scale: isSlam ? 1.7 : 1, rotate: tilt * 5 }}
      transition={{ ...DROP, ...(isSlam && { stiffness: 480, opacity: { duration: 0.12 } }), delay: on ? delay : 0 }}
      aria-hidden={!on}
      className={cn("paper px-3.5 pb-4 pt-3 sm:px-5 short:px-4 short:pb-2 short:pt-1.5", className)}
    >
      <p className="display mb-1.5 text-2xl short:mb-0.5 short:text-lg">{title}</p>
      <p className="text-base font-medium leading-snug sm:text-xl short:text-base">{children}</p>
    </m.div>
  );
}

/** Master mode: the person who wrote the trap takes a bow. */
function Author({ result, on }: { result: ResultView; on: boolean }) {
  const game = useRound();
  const master = someone(game, game.round.masterId);
  if (!master) return null;
  const isMine = master.id === game.me.id;
  const didSplit = result.points.some((entry) => entry.reason === "splitTable");
  return (
    <m.div
      initial={false}
      animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay: on ? 1.9 : 0 }}
      data-player-id={master.id}
      className="flex items-end gap-3"
    >
      <span className="w-20 shrink-0 sm:w-[min(6rem,10dvh)]">
        <Puppet seed={master.avatar.seed} imageUrl={master.avatar.imageUrl} sizes="96px" />
      </span>
      <p className="pb-2 text-lg leading-snug">
        <b className="display block text-3xl font-black text-tungsten">
          {isMine ? "Essa foi obra sua" : `Obra de ${master.name}`}
        </b>
        {didSplit ? "A mesa rachou no meio. Ponto de mestre." : "A armadilha estava nas duas perguntas."}
      </p>
    </m.div>
  );
}
