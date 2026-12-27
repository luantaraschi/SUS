"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { DAWN } from "../../../convex/game/gazette";
import { COUNT } from "../../../convex/game/orders";
import { GameContext } from "../GameProvider";
import { Lobby } from "../lobby/Lobby";
import { buildScene, type SceneOptions } from "./fixtures";

const Match = dynamic(() => import("../Match").then((mod) => mod.Match), { ssr: false });
const Podium = dynamic(() => import("../Podium").then((mod) => mod.Podium), { ssr: false });

/** `skip`: how far into the phase it opens, in ms. */
export function Scene({ skip = 0, ...options }: Omit<SceneOptions, "startedAt" | "revealed"> & { skip?: number }) {
  // Leave a moment for the chunks, so timelines are seen from the first beat.
  const [startedAt] = useState(() => Date.now() + 600 - skip);
  const [revealed, setRevealed] = useState(false);
  const key = JSON.stringify(options);
  const view = useMemo(() => buildScene({ ...(JSON.parse(key) as typeof options), startedAt, revealed }), [key, startedAt, revealed]);
  const revealAt = options.phase === "count" ? COUNT.reveal : view.round?.verdict?.timeline.revealAt ?? (options.phase === "dawn" ? DAWN.revealAt : undefined);

  // Same order as the server: silence first, the answer only when it is time.
  useEffect(() => {
    if (revealAt === undefined) return;
    const timer = setTimeout(() => setRevealed(true), startedAt + revealAt - Date.now() + 120);
    return () => clearTimeout(timer);
  }, [startedAt, revealAt]);

  return (
    <GameContext value={{ code: view.room.code, sessionId: null, view }}>
      {options.phase === "lobby" ? <Lobby /> : options.phase === "podium" ? <Podium /> : <Match />}
    </GameContext>
  );
}
