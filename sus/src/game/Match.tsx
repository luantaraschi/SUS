"use client";

import { AnimatePresence, LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import { PHASE_CUES } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { CastRow } from "./CastRow";
import { useRound } from "./GameProvider";
import { PHASES } from "./registry";
import { SocialLayer } from "./social/SocialLayer";
import { TopBar } from "./TopBar";

/** The frame around every phase: bar, screen, troupe. */
export function Match() {
  const { round, players, me } = useRound();
  const phase = PHASES[round.phase];
  useDirector(PHASE_CUES[round.phase], round.phaseSeq, round.phaseStartedAt);

  const borrowed = phase.borrows?.(round) ?? [];
  const troupe = players.filter((player) => round.participantIds.includes(player.id) && !borrowed.includes(player.id));

  return (
    <LayoutGroup>
      <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
        {phase.bare ? <span /> : <TopBar title={phase.title} />}
        <main className="relative min-h-0">
          <AnimatePresence initial={false}>
            <m.section
              key={round.phaseSeq}
              aria-label={phase.title}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.35, delay: 0.08 } }}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
              className="no-scrollbar absolute inset-0 overflow-y-auto overscroll-contain"
            >
              <phase.Screen />
            </m.section>
          </AnimatePresence>
        </main>
        {phase.cast === "ledge" ? (
          <CastRow
            players={troupe}
            meId={me.id}
            doneIds={round.gate.kind === "none" ? [] : round.gate.doneIds}
            propsFor={(player) => ({ note: player.id === round.masterId ? "mestre" : undefined })}
          />
        ) : (
          <span />
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        Rodada {round.number}. {phase.title}.
      </p>
      <SocialLayer />
    </LayoutGroup>
  );
}
