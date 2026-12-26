"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { PHASE_IDS } from "../../convex/game/types";
import { serverNow } from "@/director/clock";
import { stage } from "@/stage";
import { Mishap } from "@/features/account/Mishap";
import { Button, ButtonLink } from "@/ui";
import { toast } from "@/ui/toast";
import { GameProvider, useGameState } from "./GameProvider";
import { JoinGate } from "./JoinGate";
import { Lobby } from "./lobby/Lobby";
import { isKnownMode } from "./modes";

const loadMatch = () => import("./Match").then((mod) => mod.Match);
const loadPodium = () => import("./Podium").then((mod) => mod.Podium);
const Match = dynamic(loadMatch, { ssr: false });
const Podium = dynamic(loadPodium, { ssr: false });

export function Room({ code }: { code: string }) {
  return (
    <GameProvider code={code}>
      <RoomSwitch />
    </GameProvider>
  );
}

/** Older than this, a notice is history: reloading must not bring it back. */
const NOTICE_FRESH_MS = 12_000;

/** One address for lobby, match and podium: the set never leaves the screen. */
function RoomSwitch() {
  const { view } = useGameState();
  // Whoever is still at the door has not met these people yet.
  const notice = view?.me ? view.room.notice : null;
  const noticeId = notice?.id;

  useEffect(() => () => stage.reset(), []);
  // Fetch the match while people are still arriving, so it starts at once.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMatch();
      void loadPodium();
    }, 1200);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (notice && serverNow() - notice.at < NOTICE_FRESH_MS) toast(notice.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per notice id
  }, [noticeId]);

  if (view === undefined) return <Looking />;
  if (view === null) return <NoRoom />;
  if (!isKnownMode(view.room.modeId) || (view.round && !PHASE_IDS.includes(view.round.phase))) return <Outdated />;
  if (!view.me) return <JoinGate />;
  if (view.room.status === "playing" && view.round) return <Match />;
  if (view.room.status === "finished" && view.match) return <Podium />;
  return <Lobby />;
}

/** The set is already on screen, so words only come if the server takes its time. */
function Looking() {
  return (
    <main className="grid min-h-dvh place-content-center px-6 text-center">
      <p role="status" className="room-looking display display-shadow text-3xl text-sand">
        Procurando a sala
      </p>
      <style href="room-looking" precedence="default">{`
        .room-looking { animation: room-looking 0.5s ease-out 1.2s backwards; }
        @keyframes room-looking { from { opacity: 0; } }
      `}</style>
    </main>
  );
}

/** A tab opened before the last release, at a table that is playing something newer. */
function Outdated() {
  return (
    <Mishap
      cast="caramelo"
      light="warm"
      title="Tem peça nova"
      actions={
        <Button size="lg" onClick={() => window.location.reload()}>
          Atualizar a página
        </Button>
      }
    >
      <p>A mesa escolheu um modo que esta página ainda não conhece. Atualize e volte para o seu lugar.</p>
    </Mishap>
  );
}

function NoRoom() {
  return (
    <Mishap
      cast="filtro"
      light="suspense"
      title="Aqui não tem sala"
      actions={
        <ButtonLink href="/" size="lg">
          Voltar para o começo
        </ButtonLink>
      }
    >
      <p>O código veio errado, ou a mesa já foi embora. Peça outro convite ou abra uma sala sua.</p>
    </Mishap>
  );
}
