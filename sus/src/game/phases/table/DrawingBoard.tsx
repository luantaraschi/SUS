"use client";

import { Maximize2, RotateCcw, Square } from "lucide-react";
import * as m from "motion/react-m";
import { useMemo, useState, type ReactNode } from "react";
import type { PlayerId, RoundView, Stroke } from "../../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { Paper } from "@/game/drawing/Paper";
import { penOf } from "@/game/drawing/pens";
import { useRound } from "@/game/GameProvider";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { Button, IconButton, Sheet } from "@/ui";
import { nameOf, someone } from "../finale/people";
import { endOf, takesOf, tallyLabel, tallyOf } from "./replay";
import { ReplayPaper } from "./ReplayPaper";

type Drawing = NonNullable<RoundView["drawing"]>;

const REPLAY_MS = 18_000;
/** The last stroke stays named for a moment before the caption goes back. */
const LINGER_MS = 700;

/** A replay only this person sees, started by a tap. */
function useReplay(strokes: readonly Stroke[]) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const takes = useMemo(() => takesOf(strokes, REPLAY_MS, 350), [strokes]);
  const isOn = startedAt !== null;
  const step = useTimeline(startedAt ?? 0, isOn ? [...takes.map((take) => take.at), endOf(takes)] : [], Date.now);
  useBeats(
    startedAt ?? 0,
    isOn
      ? [
          ...takes.map(({ at }, index) => ({ at, run: () => strokes[index]?.ink && playSfx("stroke") })),
          { at: endOf(takes) + LINGER_MS, run: () => setStartedAt(null) },
        ]
      : [],
    Date.now,
  );
  return { isOn, takes, step, start: () => setStartedAt(Date.now()), stop: () => setStartedAt(null) };
}

type Replay = ReturnType<typeof useReplay>;

/**
 * The finished sheet, and the artists to question it with: a name brings that
 * person's strokes forward, and the whole thing can be drawn again in order.
 * `children` go under the names.
 */
export function DrawingBoard({
  drawing,
  start = null,
  canGrow = false,
  className,
  children,
}: {
  drawing: Drawing;
  /** Whose strokes are forward when it opens. */
  start?: PlayerId | null;
  /** Offers the sheet at full size where a crowd on a small phone squeezes it. */
  canGrow?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const [picked, setPicked] = useState<PlayerId | null>(start);
  const [isGrown, setGrown] = useState(false);
  const replay = useReplay(drawing.strokes);
  const hand = replay.isOn ? (drawing.strokes[Math.min(replay.step, drawing.strokes.length) - 1]?.playerId ?? null) : picked;

  return (
    <div
      className={cn(
        "grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-2",
        "sidebyside:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sidebyside:grid-rows-[1fr_auto_minmax(0,auto)_auto_1fr] sidebyside:gap-x-8 sidebyside:gap-y-4 short:gap-x-5! short:gap-y-1!",
        className,
      )}
    >
      <Caption drawing={drawing} only={picked} replay={replay} hint="Toque num nome" className="sidebyside:col-start-2 sidebyside:row-start-2" />
      <div className="relative z-2 grid min-h-0 min-w-0 sidebyside:col-start-1 sidebyside:row-span-full sidebyside:row-start-1">
        <Picture drawing={drawing} only={picked} replay={replay} />
        {canGrow && drawing.palette.length > 6 ? (
          <span className="absolute bottom-1 right-0 hidden [@media(max-height:44rem)_and_(max-width:36rem)]:block">
            <IconButton
              label="Abrir o desenho grande"
              onClick={() => {
                replay.stop();
                setGrown(true);
              }}
            >
              <Maximize2 className="size-5" strokeWidth={3} />
            </IconButton>
            <DrawingSheet drawing={drawing} start={picked} open={isGrown} onOpenChange={setGrown} />
          </span>
        ) : null}
      </div>
      <Artists
        drawing={drawing}
        lit={hand}
        onPick={(id) => {
          playSfx("toggle", { gain: 0.6 });
          replay.stop();
          setPicked((current) => (current === id && !replay.isOn ? null : id));
        }}
        className="sidebyside:col-start-2 sidebyside:row-start-3"
      />
      {children ? <div className="min-w-0 sidebyside:col-start-2 sidebyside:row-start-4">{children}</div> : null}
    </div>
  );
}

/** The sheet beside something else that does the choosing, like the ballot. */
export function DrawingEasel({ drawing, only, className }: { drawing: Drawing; only: PlayerId | null; className?: string }) {
  const replay = useReplay(drawing.strokes);
  return (
    <div className={cn("grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-4", className)}>
      <Caption drawing={drawing} only={only} replay={replay} hint="Toque num boneco" />
      <Picture drawing={drawing} only={only} replay={replay} className="place-items-start" />
    </div>
  );
}

/** The same board without leaving the ballot. */
export function DrawingSheet({
  drawing,
  start,
  open,
  onOpenChange,
}: {
  drawing: Drawing;
  start: PlayerId | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="O desenho" wide>
      <DrawingBoard drawing={drawing} start={start} className="h-[min(33rem,calc(86dvh-8.5rem))] lg:h-[27rem]" />
    </Sheet>
  );
}

function Picture({ drawing, only, replay, className }: { drawing: Drawing; only: PlayerId | null; replay: Replay; className?: string }) {
  const { strokes, palette } = drawing;
  const label = `Desenho da mesa, ${strokes.length} traços`;
  const size = "w-[min(100cqw,100cqh)]";
  return (
    <div className={cn("grid min-h-0 min-w-0 place-items-center p-1 [container-type:size]", className)}>
      <m.div
        initial={{ y: 36, rotate: -5, scale: 0.94 }}
        animate={{ y: 0, rotate: -0.6, scale: 1 }}
        transition={{ type: "spring", stiffness: 210, damping: 19 }}
        className="p-1"
      >
        {replay.isOn ? (
          <ReplayPaper strokes={strokes} palette={palette} takes={replay.takes} step={replay.step} label={label} className={size} />
        ) : (
          <Paper strokes={strokes} palette={palette} only={only} label={label} className={size} />
        )}
      </m.div>
    </div>
  );
}

/** Says whose strokes these are. Always two lines, so the sheet never moves. */
function Caption({
  drawing,
  only,
  replay,
  hint,
  className,
}: {
  drawing: Drawing;
  only: PlayerId | null;
  replay: Replay;
  /** What to do when nobody is picked. */
  hint: string;
  className?: string;
}) {
  const game = useRound();
  const { strokes, palette } = drawing;
  const at = Math.min(replay.step, strokes.length);
  const stroke = replay.isOn ? strokes[Math.max(0, at - 1)] : undefined;
  const who = replay.isOn ? stroke?.playerId : only;
  const detail = stroke
    ? stroke.ink
      ? `Traço ${Math.max(1, at)} de ${strokes.length}`
      : "Deixou em branco"
    : who
      ? tallyLabel(tallyOf(strokes, who))
      : hint;

  return (
    // Over the shadow the top bar casts, like the sheet.
    <div className={cn("relative z-2 flex min-w-0 items-center gap-3", className)}>
      <div aria-live={replay.isOn ? "off" : "polite"} className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          {who ? <span aria-hidden className="h-6 w-2 shrink-0 rotate-12 rounded-full ring-2 ring-paper" style={{ background: penOf(palette, who) }} /> : null}
          <span className="display display-shadow truncate pb-0.5 text-3xl max-[23.4rem]:text-2xl xl:text-4xl 2xl:text-5xl short:text-2xl!">
            {who ? nameOf(game, who) : "Quem fez isso?"}
          </span>
        </p>
        <p className="truncate text-base leading-tight text-sand sidebyside:text-xl short:text-base!">{detail}</p>
      </div>
      <Button
        tone="dark"
        size="sm"
        disabled={strokes.length === 0}
        onClick={replay.isOn ? replay.stop : replay.start}
        className="shrink-0 whitespace-nowrap"
        icon={replay.isOn ? <Square className="size-4 fill-current" aria-hidden /> : <RotateCcw className="size-5" strokeWidth={3} aria-hidden />}
      >
        {replay.isOn ? "Parar" : "Ver de novo"}
      </Button>
    </div>
  );
}

/** One tag per pen: the name, and a tally in its own ink. */
function Artists({
  drawing,
  lit,
  onPick,
  className,
}: {
  drawing: Drawing;
  lit: PlayerId | null;
  onPick: (id: PlayerId) => void;
  className?: string;
}) {
  const game = useRound();
  const { strokes, palette } = drawing;
  return (
    <ul
      aria-label="Quem desenhou"
      className={cn(
        "no-scrollbar -mx-3 grid auto-cols-[minmax(6.6rem,1fr)] grid-flow-col gap-2 overflow-x-auto overscroll-contain px-3 py-1.5",
        palette.length > 4 && "[@media(min-height:48rem)]:grid-rows-2",
        "sidebyside:mx-0 sidebyside:auto-cols-auto sidebyside:grid-flow-row sidebyside:grid-cols-3 sidebyside:grid-rows-none! sidebyside:overflow-y-auto sidebyside:px-1",
        className,
      )}
    >
      {palette.map((id) => {
        const tally = tallyOf(strokes, id);
        const isLit = id === lit;
        const player = someone(game, id);
        return (
          <li key={id} className="min-w-0">
            <button
              type="button"
              aria-pressed={isLit}
              aria-label={`${nameOf(game, id)}. ${tallyLabel(tally)}`}
              onClick={() => onPick(id)}
              className={cn(
                "paper flex h-12 w-full items-stretch gap-2 overflow-hidden pr-2 text-left transition-transform duration-250 ease-pop active:scale-95 motion-reduce:transition-none short:h-11",
                isLit && "-translate-y-1 -rotate-2 outline-3 outline-tungsten",
              )}
            >
              <span aria-hidden className="w-2 shrink-0" style={{ background: penOf(palette, id) }} />
              {player ? (
                <span className="-ml-1 hidden w-10 shrink-0 self-end lg:block">
                  <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="40px" />
                </span>
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className={cn("max-w-full self-start truncate text-base font-bold leading-tight", id === game.me.id && "bg-tungsten px-1")}>
                  {nameOf(game, id)}
                </span>
                <Tally {...tally} pen={penOf(palette, id)} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Tally({ drawn, blank, pen }: { drawn: number; blank: number; pen: string }) {
  return (
    <span aria-hidden className="mt-0.5 flex h-3.5 items-center gap-1">
      {Array.from({ length: drawn }, (_, index) => (
        <span key={index} className="h-full w-1 rounded-full odd:rotate-6 even:-rotate-6" style={{ background: pen }} />
      ))}
      {Array.from({ length: blank }, (_, index) => (
        <span key={`blank-${index}`} className="h-1 w-3 rounded-full border border-ink/60" />
      ))}
      {drawn + blank === 0 ? <span className="text-sm leading-none">nada</span> : null}
    </span>
  );
}
