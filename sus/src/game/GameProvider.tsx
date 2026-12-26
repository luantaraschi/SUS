"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import type { GameView, MyRoundView, PlayerId, PublicPlayer, RoundView } from "../../convex/game/types";
import { syncClock } from "@/director/clock";
import { useSessionId } from "@/lib/useSessionId";
import { toast } from "@/ui/toast";

const BEAT_MS = 15_000;

export type GameState = {
  code: string;
  sessionId: string | null;
  /** undefined while loading, null when the room does not exist. */
  view: GameView | null | undefined;
};

export const GameContext = createContext<GameState | null>(null);

/** The one and only match subscription. Screens read it through `useGame()`. */
export function GameProvider({ code, children }: { code: string; children: ReactNode }) {
  const sessionId = useSessionId();
  const view = useQuery(api.game.api.view, sessionId ? { code, sessionId } : "skip");
  const serverTime = useMutation(api.game.api.serverTime);
  const beat = useMutation(api.game.presence.beat);
  const isMember = Boolean(view?.me);

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void syncClock(() => serverTime({}));
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [serverTime]);

  useEffect(() => {
    if (!sessionId || !isMember) return;
    const send = () => void beat({ code, sessionId }).catch(() => undefined);
    const wake = () => {
      if (document.visibilityState === "visible") send();
    };
    send();
    const timer = setInterval(send, BEAT_MS);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [beat, code, sessionId, isMember]);

  const value = useMemo(() => ({ code, sessionId, view }), [code, sessionId, view]);
  return <GameContext value={value}>{children}</GameContext>;
}

export function useGameState(): GameState {
  const state = useContext(GameContext);
  if (!state) throw new Error("useGameState must be used inside <GameProvider>");
  return state;
}

export type Game = GameView & {
  me: PublicPlayer;
  code: string;
  isHost: boolean;
  /** Undefined when the person already left the room. */
  player: (id: PlayerId | null | undefined) => PublicPlayer | undefined;
  /** First-class name for text: falls back when the person is gone. */
  nameOf: (id: PlayerId | null | undefined) => string;
};

/** For everything rendered inside a room the player belongs to. */
export function useGame(): Game {
  const { view, code } = useGameState();
  if (!view?.me) throw new Error("useGame needs a joined room");
  const { me, players, departed } = view;
  return useMemo(() => {
    const byId = new Map(players.map((player) => [player.id, player]));
    const gone = new Map(departed?.map((player) => [player.id, player]));
    return {
      ...view,
      me,
      code,
      isHost: me.isHost,
      player: (id) => (id ? byId.get(id) : undefined),
      nameOf: (id) => (id ? ((byId.get(id) ?? gone.get(id))?.name ?? "Quem saiu") : ""),
    };
  }, [view, me, players, departed, code]);
}

/** For phase screens: the round is guaranteed. */
export function useRound(): Game & { round: RoundView; my: MyRoundView } {
  const game = useGame();
  if (!game.round || !game.my) throw new Error("useRound needs a round in progress");
  return game as Game & { round: RoundView; my: MyRoundView };
}

export function errorText(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  return "Deu ruim na conexão. Tenta de novo.";
}

type Bound = "code" | "sessionId";

/**
 * A match mutation with room and session already filled in.
 *
 *   const [vote, voting] = useGameMutation(api.game.match.vote);
 *   await vote({ targetId });
 *
 * Resolves to false when it failed; the error is already on screen by then.
 * Calls made while one is in flight are ignored, so double taps are safe.
 */
export function useGameMutation<F extends FunctionReference<"mutation", "public">>(
  reference: F,
  options: { silent?: boolean } = {},
) {
  const { code, sessionId } = useGameState();
  const mutate = useMutation(reference) as unknown as (args: Record<string, unknown>) => Promise<unknown>;
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const silent = options.silent ?? false;

  const run = useCallback(
    async (args: Omit<F["_args"], Bound>): Promise<boolean> => {
      if (!sessionId || busy.current) return false;
      busy.current = true;
      setPending(true);
      try {
        await mutate({ ...args, code, sessionId });
        return true;
      } catch (error) {
        if (!silent) toast(errorText(error), "error");
        return false;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [mutate, code, sessionId, silent],
  );

  return [run, pending] as const;
}
