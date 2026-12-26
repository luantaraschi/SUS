"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { GameContext } from "../GameProvider";
import { Lobby } from "../lobby/Lobby";
import { buildScene, type SceneOptions } from "./fixtures";

const Match = dynamic(() => import("../Match").then((mod) => mod.Match), { ssr: false });
const Podium = dynamic(() => import("../Podium").then((mod) => mod.Podium), { ssr: false });

export function Scene(options: Omit<SceneOptions, "startedAt">) {
  // Leave a moment for the chunks, so timelines are seen from the first beat.
  const [view] = useState(() => buildScene({ ...options, startedAt: Date.now() + 600 }));
  return (
    <GameContext value={{ code: view.room.code, sessionId: null, view }}>
      {options.phase === "lobby" ? <Lobby /> : options.phase === "podium" ? <Podium /> : <Match />}
    </GameContext>
  );
}
