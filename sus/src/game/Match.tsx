"use client";

import { AnimatePresence, LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import { useState, type ReactNode } from "react";
import { PHASE_CUES } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { cn } from "@/lib/cn";
import type { PlayerId } from "../../convex/game/types";
import { CastRow } from "./CastRow";
import { Haunting } from "./city/Haunting";
import { RoleChip } from "./city/RoleChip";
import { GameContext, useGameState, useRound, type GameState } from "./GameProvider";
import { modeInfo, talkOf } from "./modes";
import { PHASES } from "./registry";
import { useLives } from "./useLives";
import { SocialLayer } from "./social/SocialLayer";
import { quizTitle, titleFor } from "./titles";
import { TopBar } from "./TopBar";

/** The frame around every phase: bar, screen, troupe. */
export function Match() {
  const { room, round, my, players, me } = useRound();
  const phase = PHASES[round.phase];
  const mode = modeInfo(room.modeId);
  const title = quizTitle(round.phase, round.quiz) ?? titleFor(round.phase, my.role) ?? (round.phase === "speaking" ? talkOf(mode).title : phase.title);
  const cue = PHASE_CUES[round.phase];
  // A duel lost to a blank sheet, or to the lot after two of them, leaves no ballots to open.
  const isUnvoted = round.phase === "verdict" && round.lives !== null && round.verdict?.ballots.length === 0 && (round.verdict.accusedId !== null || round.verdict.drawIds.length > 0);
  // The same phases come back with every question. The announcer calls them once.
  const isRepeat = (round.quiz?.turns.length ?? 0) > 1 && quizTitle(round.phase, round.quiz) !== null;
  const line = isUnvoted || isRepeat ? undefined : cue.line && (mode.lines?.[cue.line] ?? cue.line);
  useDirector({ ...cue, line }, round.phaseSeq, round.phaseStartedAt);

  const borrowed = phase.borrows?.(round) ?? [];
  const troupe = players.filter((player) => round.participantIds.includes(player.id) && !borrowed.includes(player.id));

  const livesOf = useLives();
  const { city } = round;
  const isGhost = (id: PlayerId) => city !== null && round.phase !== "results" && city.fallen.some((entry) => entry.playerId === id);
  const badgeOf = (id: PlayerId) => {
    const role = city?.beyond?.roles.find((entry) => entry.playerId === id)?.role;
    return role ? <RoleChip role={role} className="mb-3" /> : null;
  };

  return (
    <LayoutGroup>
      <div className="relative grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] overflow-hidden">
        {phase.bare ? null : <TopBar title={title} />}
        <main className="relative min-h-0">
          {/* Popped out at its own size: the bar and the ledge come and go, and a
              screen that is leaving must not jump because of them. */}
          <AnimatePresence initial={false} mode="popLayout">
            <m.section
              key={round.phaseSeq}
              aria-label={title}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.35, delay: 0.08 } }}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
              className={cn(
                "no-scrollbar absolute inset-x-0 bottom-0 overflow-y-auto overflow-x-clip overscroll-contain",
                phase.bare ? "top-0" : "top-[calc(max(0.6rem,env(safe-area-inset-top))+3.75rem)] sm:top-19",
              )}
            >
              <PhaseMemory seq={round.phaseSeq}>
                <phase.Screen />
              </PhaseMemory>
            </m.section>
          </AnimatePresence>
        </main>
        {phase.cast === "ledge" ? (
          <CastRow
            players={troupe}
            slim={phase.slim?.(round)}
            isLit={round.lives !== null}
            meId={me.id}
            doneIds={round.gate.kind === "none" ? [] : round.gate.doneIds}
            propsFor={(player) => ({ isMaster: player.id === round.masterId, lives: livesOf(player.id), isGhost: isGhost(player.id), badge: badgeOf(player.id) })}
          />
        ) : (
          <span />
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        Rodada {round.number}. {title}.
      </p>
      <SocialLayer />
      {city ? <Haunting haunt={city.haunt} /> : null}
    </LayoutGroup>
  );
}

/**
 * While a screen fades out the game already holds the next phase. This keeps
 * handing it the last view that was its own, so nothing blanks on the way out.
 */
function PhaseMemory({ seq, children }: { seq: number; children: ReactNode }) {
  const live = useGameState();
  const [kept, setKept] = useState<GameState>(live);
  const isOurs = live.view?.round?.phaseSeq === seq;
  if (isOurs && live !== kept) setKept(live);
  return <GameContext value={isOurs ? live : kept}>{children}</GameContext>;
}
