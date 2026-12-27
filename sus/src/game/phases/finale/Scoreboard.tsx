"use client";

import { Check } from "lucide-react";
import * as m from "motion/react-m";
import type { PlayerId, PointReason, PublicPlayer, ResultView } from "../../../../convex/game/types";
import { useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import type { Game } from "../../GameProvider";
import { roleOf } from "../../city/roles";
import { modeInfo } from "../../modes";
import { nameOf } from "./people";

const REASONS: Record<Exclude<PointReason, "sharpEye" | "steal">, string> = {
  teamCatch: "a mesa pegou",
  escape: "SUS à solta",
  splitTable: "dividiu a mesa",
  winSide: "venceu",
  stillUp: "ficou até o fim",
};

type Row = {
  player: PublicPlayer;
  before: number;
  earned: number;
  vote: { name: string; hit: boolean } | null;
  reasons: { reason: PointReason; points: number }[];
  /** The city: what this person was, in place of one vote among many. */
  role: string | null;
};

/**
 * One line per person answers the rest: who they voted for, what they earned
 * and why, and where that leaves them. Lines trade places once points land.
 */
export function Scoreboard({
  game,
  result,
  masterId,
  doneIds,
  counted,
  startedAt,
  climbAt,
  className,
}: {
  game: Game;
  result: ResultView;
  masterId: PlayerId | null;
  doneIds: PlayerId[];
  /** The points are in, so the order may change. */
  counted: boolean;
  startedAt: number;
  climbAt: number;
  className?: string;
}) {
  const rows: Row[] = game.players
    .filter((player) => !player.isSpectator)
    .map((player) => {
      const reasons = result.points.filter((entry) => entry.playerId === player.id);
      const earned = reasons.reduce((sum, entry) => sum + entry.points, 0);
      const ballot = result.ballots.find((entry) => entry.voterId === player.id);
      return {
        player,
        earned,
        reasons,
        role: result.city ? roleOf(result.city.roles.find((entry) => entry.playerId === player.id)?.role).name : null,
        before: player.score - earned,
        vote: ballot
          ? { name: nameOf(game, ballot.targetId), hit: result.impostorIds.includes(ballot.targetId) }
          : null,
      };
    });
  const worth = (row: Row) => (counted ? row.player.score : row.before);
  const sorted = [...rows].sort((left, right) => worth(right) - worth(left));

  return (
    <section aria-label="Placar" className={cn("board px-3 py-2 sm:px-5 sm:py-3", className)}>
      <ol>
        {sorted.map((row) => {
          const place = 1 + sorted.filter((other) => worth(other) > worth(row)).length;
          const isImpostor = result.impostorIds.includes(row.player.id);
          const isMe = row.player.id === game.me.id;
          return (
            <m.li
              key={row.player.id}
              layout="position"
              transition={{ type: "spring", stiffness: 210, damping: 25 }}
              className="relative flex items-center gap-2.5 border-b border-paper/10 py-2 last:border-0 sm:gap-4"
            >
              <span className="display w-6 shrink-0 text-center text-2xl tabular-nums text-sand">{place}</span>
              <span
                // Impostors already stand on the stage above under this id.
                data-player-id={isImpostor ? undefined : row.player.id}
                className={cn(
                  "relative w-12 shrink-0 self-end overflow-hidden rounded-t-full sm:w-14",
                  isImpostor && "bg-sus",
                  !row.player.isOnline && !row.player.isBot && "grayscale",
                )}
              >
                <Puppet seed={row.player.avatar.seed} imageUrl={row.player.avatar.imageUrl} idle={false} sizes="56px" />
                {doneIds.includes(row.player.id) ? (
                  <m.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 520, damping: 18 }}
                    className="absolute bottom-0 right-0 grid size-5 place-items-center rounded-full bg-mint text-ink"
                  >
                    <Check className="size-3.5" strokeWidth={4} aria-label="já confirmou" />
                  </m.span>
                ) : null}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-lg font-bold leading-tight", isMe && "text-tungsten")}>{row.player.name}</p>
                <Story row={row} isMaster={row.player.id === masterId} prize={modeInfo(game.room.modeId).secret.the} />
              </div>
              <Climb startedAt={startedAt} at={climbAt} from={row.before} points={row.earned} />
            </m.li>
          );
        })}
      </ol>
    </section>
  );
}

function Story({ row, isMaster, prize }: { row: Row; isMaster: boolean; prize: string }) {
  const sharp = row.reasons.find((entry) => entry.reason === "sharpEye");
  const others = row.reasons.filter((entry) => entry.reason !== "sharpEye");
  if (row.role !== null) return <CityStory row={row} role={row.role} />;
  const plus = (points: number) => <b className="font-bold text-tungsten">+{points}</b>;
  return (
    <p className="text-base leading-snug text-sand [overflow-wrap:anywhere]">
      {isMaster ? (
        "escreveu as perguntas"
      ) : row.vote ? (
        <>
          votou em <span className={cn("font-semibold text-paper", row.vote.hit && "text-sus")}>{row.vote.name}</span>
          {sharp && row.vote.hit ? <> {plus(sharp.points)}</> : null}
        </>
      ) : (
        "não votou"
      )}
      {/* A runoff keeps the point of whoever was right the first time. */}
      {sharp && !row.vote?.hit ? <span className="block">acertou no 1º turno {plus(sharp.points)}</span> : null}
      {others.map((entry, index) => (
        <span key={index} className="block">
          {entry.reason === "steal" ? `roubou ${prize}` : REASONS[entry.reason as keyof typeof REASONS]} {plus(entry.points)}
        </span>
      ))}
    </p>
  );
}

/** What they were, then every point with its reason. */
function CityStory({ row, role }: { row: Row; role: string }) {
  return (
    <p className="text-base leading-snug text-sand [overflow-wrap:anywhere]">
      <span className="font-semibold text-paper">{role}</span>
      {row.reasons.map(({ reason, points }) => (
        <span key={reason}>
          {", "}
          {reason === "sharpEye" ? "votou certo" : REASONS[reason as keyof typeof REASONS]} <b className="font-bold text-tungsten">+{points}</b>
        </span>
      ))}
    </p>
  );
}

const TICK_MS = 190;

/** Counts up one point at a time, on the table's clock. */
function Climb({ startedAt, at, from, points }: { startedAt: number; at: number; from: number; points: number }) {
  const landed = useTimeline(
    startedAt,
    Array.from({ length: Math.max(0, points) }, (_, index) => at + index * TICK_MS),
  );
  return (
    <span className="display min-w-10 shrink-0 text-right text-4xl tabular-nums">
      <m.span
        key={landed}
        initial={landed > 0 ? { scale: 1.7, y: -6 } : false}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 17 }}
        className={cn("inline-block origin-right", landed > 0 && "text-tungsten")}
      >
        {from + landed}
      </m.span>
    </span>
  );
}
