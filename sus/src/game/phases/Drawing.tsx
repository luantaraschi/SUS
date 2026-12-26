"use client";

import { useIsPresent } from "motion/react";
import * as m from "motion/react-m";
import { useMutation, useQuery } from "convex/react";
import { Eraser } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { api } from "../../../convex/_generated/api";
import { decodeInk, INK } from "../../../convex/game/ink";
import type { PlayerId, RoundView, SpeakingView } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { serverNow, useLastCall } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Button } from "@/ui";
import { CastMember } from "../CastMember";
import { CrayonInHand, CrayonShape } from "../drawing/Crayon";
import css from "../drawing/drawing.module.css";
import { Paper, PEN_WIDTH } from "../drawing/Paper";
import { lineAt } from "../drawing/path";
import { penOf } from "../drawing/pens";
import { toGrid } from "../drawing/stroke";
import { usePen, type Hand, type Pen } from "../drawing/usePen";
import { useWatched } from "../drawing/useWatched";
import { useGameMutation, useGameState, useRound } from "../GameProvider";
import { joinNames } from "./opening/names";
import { PeekSecret } from "./opening/PeekSecret";
import { CallVote } from "./table/CallVote";

/** A turn older than this started before we were looking: no fanfare. */
const FRESH_MS = 2500;
/** The pen is taken just before the server closes the turn, so the table gets the whole stroke. */
const LAST_CALL_MS = 700;
/** How far from a line a finger may land and still mean it. In grid units. */
const REACH = 46;

type Sheet = NonNullable<RoundView["drawing"]>;

export function Drawing() {
  const { speaking, drawing } = useRound().round;
  if (!drawing || !speaking?.order[speaking.index]) return null;
  return <Easel drawing={drawing} speaking={speaking} />;
}

function Easel({ drawing, speaking }: { drawing: Sheet; speaking: SpeakingView }) {
  const { me, round, room, player, nameOf } = useRound();
  const { code, sessionId } = useGameState();
  const { strokes, palette } = drawing;
  const { index, lap, laps, turnStartedAt, turnEndsAt } = speaking;
  const artistId = speaking.order[index]!;
  const artist = player(artistId);
  const isMine = artistId === me.id;
  const agreedLaps = room.settings.drawLaps;
  // On the way out the next phase is already running, and it has no live stroke.
  const isPresent = useIsPresent();

  const share = useMutation(api.game.match.sketch);
  const { pen, pad, line, crayon, stub, hand } = usePen(isMine ? turnStartedAt : null, async (ink, seenAt) => {
    if (sessionId) await share({ code, sessionId, ink, seenAt });
  });

  // On my turn, only until I touch the paper: it brings my stroke back after a reload.
  const isWatching = isPresent && (!isMine || pen.status === "ready");
  const sketch = useQuery(api.game.api.sketch, sessionId && isWatching ? { code, sessionId } : "skip");
  const liveInk = sketch?.playerId === artistId && sketch.turnStartedAt === turnStartedAt ? sketch.ink : null;
  useEffect(() => {
    if (isMine && liveInk) hand.current?.restore(decodeInk(liveInk) ?? []);
  }, [hand, isMine, liveInk]);

  // A stroke that lands is finished in front of the table before it joins the
  // rest, unless it is mine, blank, or the next one is already on its way.
  const [settled, setSettled] = useState(strokes.length);
  const last = strokes.at(-1);
  const landing = strokes.length > settled && last?.ink && last.playerId !== me.id && (isMine || !liveInk) ? last : null;
  if (strokes.length !== settled && !landing) setSettled(strokes.length);
  const subject = landing
    ? { id: landing.playerId, key: `${landing.lap}-${landing.playerId}`, ink: landing.ink, isFinal: true }
    : isMine
      ? null
      : { id: artistId, key: `${lap}-${artistId}`, ink: liveInk, isFinal: false };
  const { line: watchedLine, crayon: watchedCrayon } = useWatched(isPresent ? subject : null, () => setSettled(strokes.length));

  const [only, setOnly] = useState<PlayerId | null>(null);
  const [turnSeen, setTurnSeen] = useState(turnStartedAt);
  if (turnSeen !== turnStartedAt) {
    setTurnSeen(turnStartedAt);
    if (isMine) setOnly(null);
  }
  const pick = (id: PlayerId | null) => {
    if (id || only) playSfx("toggle");
    setOnly((current) => (current === id ? null : id));
  };

  useEffect(() => {
    stage.light(isMine ? "warm" : "suspense");
    stage.camera(isMine ? "tight" : "close");
    if (serverNow() - turnStartedAt > FRESH_MS) return;
    if (isMine) {
      playSfx("turnMine");
      buzz([70, 50, 70, 50, 160]);
    } else {
      playSfx("turnPass");
    }
  }, [isMine, turnStartedAt]);

  const canCall = round.callVote !== null;
  const couldCall = useRef(canCall);
  useEffect(() => {
    if (canCall && !couldCall.current) {
      playSfx("spotlight");
      buzz(40);
    }
    couldCall.current = canCall;
  }, [canCall]);

  if (!artist) return null;
  const isAway = !artist.isOnline && !artist.isBot;

  return (
    <div className={css.easel}>
      <p role="status" className="sr-only">
        {isMine ? "É a sua vez de desenhar." : `${artist.name} está desenhando.`} {lapLine(lap, laps, agreedLaps)}.
        {canCall ? " Já dá pra votar." : ""}
      </p>
      <div className={css.frame}>
        <section aria-label="Quem desenha" className={css.head}>
          <div className={css.stand}>
            <div className={css.actor}>
              <CastMember key={artist.id} player={artist} isMe={isMine} showName={false} eager sizes="(min-width: 64rem) 384px, 160px" />
            </div>
            <Nameplate
              name={artist.name}
              pen={pen}
              isMine={isMine}
              isAway={isAway}
              turnKey={turnStartedAt}
              extra={canCall && !isMine ? `Já dá pra votar! ${lapLine(lap, laps, agreedLaps)}.` : null}
            />
          </div>
        </section>

        <m.div
          className={cn(css.sheet, "relative")}
          initial={{ y: 40, rotate: -3 }}
          animate={{ y: 0, rotate: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 20 }}
        >
          <span
            aria-hidden
            className={cn(
              "absolute -inset-1.5 rounded-[0.7rem] bg-tungsten shadow-[0_0_2.2rem_rgb(255_183_50/0.55)] transition-[opacity,transform] duration-300 ease-pop",
              isMine ? "opacity-100" : "scale-97 opacity-0",
            )}
          />
          <Paper
            strokes={strokes}
            palette={palette}
            only={only}
            upTo={landing ? strokes.length - 1 : strokes.length}
            label={paperLabel(strokes.length)}
            className="size-full"
          >
            <svg aria-hidden viewBox={`0 0 ${INK.grid} ${INK.grid}`} className="absolute inset-0 size-full">
              <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={PEN_WIDTH}>
                <path
                  ref={watchedLine}
                  stroke={penOf(palette, subject?.id ?? artistId)}
                  className={cn("transition-opacity duration-300 motion-reduce:transition-none", only && only !== subject?.id && "opacity-15")}
                />
                <path ref={line} stroke={penOf(palette, me.id)} />
              </g>
            </svg>
          </Paper>
          <Pin className="left-2.5" />
          <Pin className="right-2.5" />
          {isMine ? (
            <div
              ref={pad}
              data-no-throw
              aria-label="Folha de desenho. Arraste para fazer o seu traço."
              role="application"
              className={cn("absolute inset-0 touch-none select-none [-webkit-touch-callout:none]", pen.status === "done" ? "cursor-default" : "cursor-crosshair")}
            />
          ) : (
            <Finder drawing={drawing} onPick={pick} />
          )}
          {only ? <Whose key={only} drawing={drawing} id={only} name={only === me.id ? "Você" : nameOf(only)} /> : null}
          {subject ? <CrayonInHand key={subject.key} ref={watchedCrayon} color={penOf(palette, subject.id)} /> : null}
          {isMine ? <CrayonInHand key={turnStartedAt} ref={crayon} color={penOf(palette, me.id)} /> : null}
        </m.div>

        <div className={cn(css.tray, "flex min-h-0 flex-col justify-end gap-3 lg:justify-center")}>
          <Order drawing={drawing} speaking={speaking} only={only} onPick={pick} agreedLaps={agreedLaps} />
          <Tray drawing={drawing} artistId={artistId} only={only} onPick={pick} className={isMine ? "hidden short:sidebyside:block" : undefined} />
          {isMine ? <Stub pen={pen} stub={stub} color={penOf(palette, me.id)} /> : null}
        </div>

        <div className={css.slot}>
          {isMine ? (
            <MyTurn key={turnStartedAt} seenAt={turnStartedAt} pen={pen} hand={hand} endsAt={turnEndsAt} />
          ) : (
            <Flip key={canCall ? "call" : "laps"}>
              <CallVoteOrLaps canCall={canCall} speaking={speaking} agreedLaps={agreedLaps} />
            </Flip>
          )}
        </div>
      </div>
    </div>
  );
}

function Pin({ className }: { className: string }) {
  return <span aria-hidden className={cn("pointer-events-none absolute top-2 size-3 rounded-full bg-tomato shadow-[0_0.14rem_0.2rem_rgb(10_4_6/0.5)]", className)} />;
}

const paperLabel = (count: number) => `Desenho da mesa, ${count === 0 ? "ainda em branco" : count === 1 ? "1 traço" : `${count} traços`}`;

/** "Volta 2 de 2 até o voto", and then the laps nobody promised. */
function lapLine(lap: number, laps: number, agreed: number) {
  if (lap > agreed) return `Volta extra ${lap - agreed} de ${laps - agreed}`;
  return agreed === 1 ? "Uma volta só até o voto" : `Volta ${lap} de ${agreed} até o voto`;
}

function Nameplate({
  name,
  pen,
  isMine,
  isAway,
  turnKey,
  extra,
}: {
  name: string;
  pen: Pen;
  isMine: boolean;
  isAway: boolean;
  turnKey: number;
  extra: string | null;
}) {
  const mine =
    pen.nudges > 0
      ? "É um traço só! Errou? Refaz."
      : pen.isDry
        ? "Acabou o giz! Ficou assim."
        : pen.status === "done"
          ? "Ficou bom? Então manda."
          : "Um traço, sem tirar o dedo.";
  return (
    <m.div
      key={turnKey}
      initial={{ y: 26, scale: 0.86, rotate: isMine ? -3 : 0 }}
      animate={{ y: 0, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: isMine ? 13 : 24 }}
      className={cn(css.plate, "felt relative z-1 px-5 py-3 lg:text-center", isMine ? "felt-tungsten text-ink" : "felt-velvet text-paper")}
    >
      <h2 className="display line-clamp-2 text-3xl [overflow-wrap:anywhere] lg:text-5xl">{isMine ? "É a sua vez!" : name}</h2>
      <p aria-live={isMine ? "polite" : undefined} className="text-base font-medium leading-tight sm:text-lg">
        {isMine ? mine : isAway ? "Caiu a conexão. A vez passa sozinha." : "está desenhando"}
      </p>
      {extra ? <p className={cn(css.extra, "mt-1 text-base font-semibold leading-tight text-tungsten")}>{extra}</p> : null}
    </m.div>
  );
}

/** Tap a line to know whose it is. */
function Finder({ drawing, onPick }: { drawing: Sheet; onPick: (id: PlayerId | null) => void }) {
  const lines = useMemo(() => drawing.strokes.map(({ ink }) => (ink && decodeInk(ink)) || []), [drawing.strokes]);
  const find = (event: MouseEvent<HTMLDivElement>) => {
    const at = toGrid(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    onPick(drawing.strokes[lineAt(lines, at, REACH)]?.playerId ?? null);
  };
  // The crayons in the tray do the same for whoever is not pointing at things.
  return <div data-no-throw onClick={find} className="absolute inset-0 cursor-help touch-manipulation" />;
}

/** The name, pinned where that person's first line begins. */
function Whose({ drawing, id, name }: { drawing: Sheet; id: PlayerId; name: string }) {
  const ink = drawing.strokes.find((stroke) => stroke.playerId === id && stroke.ink)?.ink;
  const [x, y] = (ink && decodeInk(ink)?.[0]) || [INK.grid / 2, INK.grid / 2];
  const within = (value: number, from: number, to: number) => `${Math.min(to, Math.max(from, (value / INK.grid) * 100))}%`;
  return (
    <span aria-live="polite" className="pointer-events-none absolute -translate-x-1/2 -translate-y-full" style={{ left: within(x, 18, 82), top: within(y, 14, 98) }}>
      <m.span
        initial={{ y: 10, scale: 0.6, rotate: -9 }}
        animate={{ y: -8, scale: 1, rotate: -2 }}
        transition={{ type: "spring", stiffness: 520, damping: 20 }}
        className="flex max-w-40 items-center gap-1.5 rounded-[0.3rem] bg-ink px-2 py-1 text-base font-bold leading-tight text-paper shadow-[0_0.25rem_0.6rem_rgb(10_4_6/0.4)]"
      >
        <span aria-hidden className="h-4 w-1.5 shrink-0 rotate-12 rounded-full ring-1 ring-paper" style={{ background: penOf(drawing.palette, id) }} />
        <span className="truncate">{ink ? name : `${name}: nada ainda`}</span>
      </m.span>
    </span>
  );
}

/** One crayon per person, standing in the tray. Whoever draws has theirs in hand. */
function Tray({
  drawing,
  artistId,
  only,
  onPick,
  className,
}: {
  drawing: Sheet;
  artistId: PlayerId;
  only: PlayerId | null;
  onPick: (id: PlayerId) => void;
  className?: string;
}) {
  const { nameOf, me } = useRound();
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const spot = row.current?.querySelector<HTMLElement>(`[data-pen="${only ?? artistId}"]`);
    if (spot && row.current) row.current.scrollTo({ left: spot.offsetLeft - row.current.clientWidth / 2 + spot.offsetWidth / 2, behavior: "smooth" });
  }, [only, artistId]);

  return (
    <div className={cn("relative lg:hidden", className)}>
      <span aria-hidden className={cn(css.rail, "absolute inset-x-0 bottom-3 h-2.5 rounded-[0.2rem]")} />
      <ul ref={row} aria-label="De quem é cada cor" className="no-scrollbar relative flex overflow-x-auto overscroll-contain">
        {drawing.palette.map((id) => {
          const isPicked = id === only;
          return (
            <li key={id} data-pen={id} className="min-w-13 flex-1">
              <button
                type="button"
                aria-pressed={isPicked}
                aria-label={`Traços de ${nameOf(id)}`}
                onClick={() => onPick(id)}
                className={cn(
                  "flex h-12 w-full flex-col items-center px-0.5 transition-opacity duration-200 [clip-path:inset(-1rem_0_0_0)]",
                  only && !isPicked && "opacity-55",
                )}
              >
                <span className="relative h-8 w-full overflow-hidden">
                  <span
                    className={cn(
                      "absolute left-1/2 top-9 block w-20 origin-[0_50%] -translate-y-1/2 rotate-90 transition-transform duration-300 ease-pop motion-reduce:transition-none",
                      isPicked ? "-translate-y-[2.6rem]" : id === artistId ? "translate-y-3" : "-translate-y-[2.05rem]",
                    )}
                  >
                    <CrayonShape color={penOf(drawing.palette, id)} className="block w-full" />
                  </span>
                </span>
                <span
                  className={cn(
                    "relative -mt-1 max-w-full truncate rounded-[0.2rem] bg-paper px-1 text-sm font-bold leading-[1.2rem] tracking-tight text-ink shadow-[0_0.1rem_0_var(--color-paper-deep)]",
                    id === artistId && "bg-tungsten shadow-[0_0.1rem_0_var(--color-tungsten-deep)]",
                  )}
                >
                  {id === me.id ? "Você" : nameOf(id)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The same crayons with room to breathe: the running order on the wall. */
function Order({
  drawing,
  speaking,
  only,
  onPick,
  agreedLaps,
}: {
  drawing: Sheet;
  speaking: SpeakingView;
  only: PlayerId | null;
  onPick: (id: PlayerId) => void;
  agreedLaps: number;
}) {
  const { nameOf, me } = useRound();
  const { order, index, lap, laps } = speaking;
  // Whoever left still has lines on the paper.
  const gone = drawing.palette.filter((id) => !order.includes(id) && drawing.strokes.some((stroke) => stroke.playerId === id));
  return (
    <aside className="hidden min-h-0 lg:flex lg:flex-col">
      <div className="paper mx-auto flex min-h-0 w-full max-w-80 rotate-[0.8deg] flex-col px-4 pb-3 pt-5">
        <span aria-hidden className="absolute left-1/2 top-1.5 size-3.5 rounded-full bg-tomato shadow-[0_0.1rem_0.2rem_rgb(10_4_6/0.5)]" />
        <h3 className="display px-2 text-2xl">{lapLine(lap, laps, agreedLaps)}</h3>
        <ol className="no-scrollbar mt-1.5 min-h-0 overflow-y-auto">
          {[...order, ...gone].map((id, place) => {
            const isNow = place === index;
            return (
              <li key={id} aria-current={isNow ? "step" : undefined} className="relative">
                {isNow ? <m.span layoutId="draw-order-marker" className="absolute inset-0 rounded-[0.3rem] bg-tungsten" /> : null}
                <button
                  type="button"
                  aria-pressed={id === only}
                  aria-label={`Traços de ${nameOf(id)}`}
                  onClick={() => onPick(id)}
                  className={cn(
                    "relative flex min-h-11 w-full items-center gap-3 overflow-hidden rounded-[0.3rem] px-2 text-left text-xl transition-opacity duration-200 hover:bg-ink/6",
                    isNow && "font-bold",
                    only && only !== id && "opacity-55",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "block w-16 shrink-0 transition-transform duration-300 ease-pop motion-reduce:transition-none",
                      id === only ? "translate-x-1.5" : "-translate-x-6",
                    )}
                  >
                    <CrayonShape color={penOf(drawing.palette, id)} className="block w-full -scale-x-100" />
                  </span>
                  <span className={cn("-ml-4 truncate", place < index && "text-ink/65")}>
                    {nameOf(id)}
                    {id === me.id ? " (você)" : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}

/** My crayon lying in the tray, shorter as the stroke grows. */
function Stub({ pen, stub, color }: { pen: Pen; stub: RefObject<HTMLDivElement | null>; color: string }) {
  return (
    <div className="relative h-12 w-full shrink-0">
      <p className="sr-only" role="status">
        {pen.isDry ? "O giz acabou." : ""}
      </p>
      <div aria-hidden className="absolute inset-x-0 bottom-3 top-0 overflow-hidden rounded-l-full">
        <div
          ref={stub}
          className={cn("absolute inset-0 flex items-center", pen.status === "ready" && "transition-transform duration-500 ease-stage motion-reduce:transition-none")}
        >
          <CrayonShape color={color} preserveAspectRatio="none" className="h-8 w-full" />
        </div>
      </div>
      <span aria-hidden className={cn(css.rail, "absolute inset-x-0 bottom-1 h-2.5 rounded-[0.2rem]")} />
      <span
        aria-hidden
        className={cn(
          "display display-shadow absolute inset-y-0 left-1 bottom-3 grid place-items-center text-xl transition-opacity duration-200",
          pen.isDry ? "opacity-100" : "opacity-0",
        )}
      >
        Acabou o giz!
      </span>
    </div>
  );
}

/** Redo, hand in, peek. Nothing here knows the role. */
function MyTurn({ seenAt, pen, hand, endsAt }: { seenAt: number; pen: Pen; hand: RefObject<Hand | null>; endsAt: number | null }) {
  const [passTurn, passing] = useGameMutation(api.game.match.passTurn);
  const isDone = pen.status === "done";

  useLastCall(endsAt, LAST_CALL_MS, () => {
    const ink = hand.current?.seal();
    if (ink) void passTurn({ ink, seenAt });
  });

  return (
    <div className="flex items-stretch gap-3 short:sidebyside:flex-wrap short:sidebyside:gap-y-2">
      <m.div key={pen.nudges} animate={pen.nudges > 0 ? { rotate: [0, -7, 6, -4, 0] } : undefined} transition={{ duration: 0.4 }} className="flex short:sidebyside:flex-1">
        <Button
          tone="dark"
          disabled={!isDone || passing}
          onClick={() => hand.current?.redo()}
          className="h-16 w-20 flex-col gap-0.5 px-1 text-lg short:sidebyside:h-14 short:sidebyside:w-full short:sidebyside:gap-0"
          icon={<Eraser aria-hidden className="size-6" strokeWidth={2.4} />}
        >
          Refazer
        </Button>
      </m.div>
      <m.div className="flex min-w-0 flex-1 short:sidebyside:order-first short:sidebyside:basis-full" initial={false} animate={{ scale: isDone ? [1, 1.07, 1] : 1 }} transition={{ duration: 0.35 }}>
        <Button
          size="lg"
          disabled={!isDone}
          pending={passing}
          onClick={() => {
            const ink = hand.current?.ink();
            if (ink) void passTurn({ ink, seenAt });
          }}
          className="min-w-0 flex-1 px-3 text-4xl"
        >
          Pronto!
        </Button>
      </m.div>
      <PeekSecret className="w-20 short:sidebyside:h-14 short:sidebyside:flex-1" />
    </div>
  );
}

/** Turns over in place, so the sheet above never moves. */
function Flip({ children }: { children: ReactNode }) {
  return (
    <m.div initial={{ rotateX: -80, y: 8 }} animate={{ rotateX: 0, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 16 }} className="[transform-origin:50%_100%]">
      {children}
    </m.div>
  );
}

function CallVoteOrLaps({ canCall, speaking, agreedLaps }: { canCall: boolean; speaking: SpeakingView; agreedLaps: number }) {
  const { my, me, nameOf } = useRound();
  const peek = my.role === "spectator" ? null : <PeekSecret className={canCall ? "w-20 sm:w-24" : "w-20 sm:w-24 short:sidebyside:h-14 short:sidebyside:w-full"} />;
  if (canCall) return <CallVote quiet>{peek}</CallVote>;

  const { order, index, lap, laps } = speaking;
  const queue = [...order.slice(index + 1), ...(lap < laps ? order : [])];
  const wait = queue.indexOf(me.id) + 1;
  return (
    <div className="flex items-stretch gap-3 short:sidebyside:flex-col short:sidebyside:gap-2">
      <div className="board flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4">
        {/* On a wide screen the running order says it. */}
        <p className="display truncate text-xl lg:hidden short:block">{lapLine(lap, laps, agreedLaps)}</p>
        <p className={cn("truncate text-base leading-tight text-sand lg:line-clamp-2 lg:whitespace-normal xl:text-lg xl:leading-tight lg:wrap-anywhere", wait === 1 && "font-semibold text-tungsten")}>
          {wait === 1 ? "Depois é a sua vez!" : `Depois vem ${joinNames(queue.slice(0, 1).map(nameOf))}`}
        </p>
      </div>
      {peek}
    </div>
  );
}
