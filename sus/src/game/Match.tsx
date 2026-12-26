"use client";

import { AnimatePresence, LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import { useState, type ReactNode } from "react";
import type { MyRoundView, RoundView } from "../../convex/game/types";
import { PHASE_CUES } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { cn } from "@/lib/cn";
import { CastRow } from "./CastRow";
import { GameContext, useGameState, useRound, type GameState } from "./GameProvider";
import { modeInfo } from "./modes";
import { PHASES } from "./registry";
import { SocialLayer } from "./social/SocialLayer";
import { TopBar } from "./TopBar";

/** The frame around every phase: bar, screen, troupe. */
export function Match() {
  const { room, round, my, players, me } = useRound();
  const phase = PHASES[round.phase];
  const title = titleFor(round, my) ?? phase.title;
  const cue = PHASE_CUES[round.phase];
  const line = cue.line && (modeInfo(room.modeId).lines?.[cue.line] ?? cue.line);
  useDirector({ ...cue, line }, round.phaseSeq, round.phaseStartedAt);

  const borrowed = phase.borrows?.(round) ?? [];
  const troupe = players.filter((player) => round.participantIds.includes(player.id) && !borrowed.includes(player.id));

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
            meId={me.id}
            doneIds={round.gate.kind === "none" ? [] : round.gate.doneIds}
            propsFor={(player) => ({ isMaster: player.id === round.masterId })}
          />
        ) : (
          <span />
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        Rodada {round.number}. {title}.
      </p>
      <SocialLayer />
    </LayoutGroup>
  );
}

/** The same phase asks different things of different chairs. */
function titleFor(round: RoundView, my: MyRoundView): string | null {
  switch (round.phase) {
    case "writing":
      return my.role === "master" ? "Arme a cilada" : "Hora do mestre";
    case "deal":
      return my.secret ? null : "Os envelopes";
    case "answering":
      return my.role === "crew" || my.role === "impostor" ? null : "A mesa responde";
    default:
      return null;
  }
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
