"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { stage } from "@/stage";
import { ButtonLink } from "@/ui";
import { toast } from "@/ui/toast";
import { GameProvider, useGameState } from "./GameProvider";
import { JoinGate } from "./JoinGate";
import { Lobby } from "./lobby/Lobby";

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

/** One address for lobby, match and podium: the set never leaves the screen. */
function RoomSwitch() {
  const { view } = useGameState();
  const notice = view?.room.notice ?? null;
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
    if (notice) toast(notice.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per notice id
  }, [noticeId]);

  if (view === undefined) return <p className="sr-only">Procurando a sala</p>;
  if (view === null) return <NoRoom />;
  if (!view.me) return <JoinGate />;
  if (view.room.status === "playing" && view.round) return <Match />;
  if (view.room.status === "finished" && view.match) return <Podium />;
  return <Lobby />;
}

function NoRoom() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-6 px-6 text-center">
      <h1 className="display display-shadow text-6xl">Essa sala fechou</h1>
      <p className="max-w-sm text-lg text-sand">O código pode estar errado, ou a mesa já foi embora.</p>
      <ButtonLink href="/" size="lg">
        Voltar para o começo
      </ButtonLink>
    </main>
  );
}
