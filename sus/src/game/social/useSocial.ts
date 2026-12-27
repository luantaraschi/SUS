"use client";

import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { GameView, PlayerId, StageEvent } from "../../../convex/game/types";
import { serverNow } from "@/director/clock";
import { toast } from "@/ui/toast";
import { errorText, useGame, useGameState } from "../GameProvider";
import { clearStage, createIntake, drop, perform, type Doing } from "./live";

/** The server refuses anything faster; this keeps double taps from asking. */
const GAP_MS = 320;
const TYPING_REFRESH_MS = 3000;
const TYPING_IDLE_MS = 2500;

const NO_EVENTS: readonly StageEvent[] = [];
const NO_IDS: readonly PlayerId[] = [];

export type Send = (kind: Doing["kind"], text: string, targetId?: PlayerId) => Promise<boolean>;

/**
 * Development only, for /dev/cena, where there is no server:
 *   dispatchEvent(new CustomEvent("sus:social", { detail: { playerId: "player1", kind: "text", text: "oi" } }))
 *   dispatchEvent(new CustomEvent("sus:social", { detail: { typing: ["player2"] } }))
 */
type DevDetail = Partial<StageEvent> & { typing?: PlayerId[] };

/** Out of a city that is still going: what this person says only reaches the other ghosts. */
export const isGhostNow = (my: GameView["my"], round: GameView["round"]) => my?.city?.isGhost === true && round?.phase !== "results";

export function useSocial() {
  const { code, sessionId } = useGameState();
  const { me, my, round } = useGame();
  const isGhostly = isGhostNow(my, round);
  const meId = me.id;
  const room = sessionId ? { code, sessionId } : "skip";
  const fromServer = useQuery(api.game.social.recent, room);
  const typingNow = useQuery(api.game.social.typing, room) ?? NO_IDS;
  const sendEvent = useMutation(api.game.social.send);
  const sendTyping = useMutation(api.game.social.setTyping);

  const [local, setLocal] = useState<readonly StageEvent[]>(NO_EVENTS);
  const [localTyping, setLocalTyping] = useState<readonly PlayerId[]>(NO_IDS);
  const [meTyping, setMeTyping] = useState(false);
  const intake = useMemo(() => createIntake((playerId) => playerId === meId), [meId]);

  useEffect(() => {
    if (fromServer) intake.take(fromServer);
  }, [fromServer, intake]);
  useEffect(() => clearStage, []);

  const record = useCallback((event: Doing) => {
    setLocal((events) => [...events.slice(-59), { ...event, isGhostly: event.isGhostly ?? false, id: `local-${events.length}-${Date.now()}`, sentAt: serverNow() }]);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const receive = (raw: Event) => {
      const { typing, playerId, kind = "text", text = "", targetId = null, isGhostly = false } = (raw as CustomEvent<DevDetail>).detail;
      if (typing) setLocalTyping(typing);
      if (!playerId) return;
      record({ playerId, kind, text, targetId, isGhostly });
      perform({ playerId, kind, text, targetId, isGhostly }, false);
    };
    window.addEventListener("sus:social", receive);
    return () => window.removeEventListener("sus:social", receive);
  }, [record]);

  const lastSent = useRef(0);
  const send = useCallback<Send>(
    async (kind, text, targetId) => {
      const now = performance.now();
      if (now - lastSent.current < GAP_MS) return false;
      lastSent.current = now;
      // The tap is the event: it plays here at once and the echo is skipped.
      const event: Doing = { kind, text, playerId: meId, targetId: targetId ?? null, isGhostly };
      const key = perform(event, true);
      if (!sessionId) {
        record(event);
        return true;
      }
      intake.expect(kind);
      try {
        await sendEvent({ code, sessionId, kind, text, targetId });
        return true;
      } catch (error) {
        intake.forget(kind);
        if (key) drop(key);
        toast(errorText(error));
        return false;
      }
    },
    [code, sessionId, meId, isGhostly, intake, record, sendEvent],
  );

  // Typing: say it once, repeat while it goes on, take it back after a pause.
  const typing = useRef<{ on: boolean; saidAt: number; idle?: ReturnType<typeof setTimeout> }>({ on: false, saidAt: 0 });
  const tell = useCallback(
    (on: boolean) => {
      const state = typing.current;
      const now = performance.now();
      if (on === state.on && !(on && now - state.saidAt > TYPING_REFRESH_MS)) return;
      state.on = on;
      state.saidAt = now;
      setMeTyping(on);
      if (sessionId) void sendTyping({ code, sessionId, typing: on }).catch(() => undefined);
    },
    [code, sessionId, sendTyping],
  );
  const setTyping = useCallback(
    (on: boolean) => {
      clearTimeout(typing.current.idle);
      if (on) typing.current.idle = setTimeout(tell, TYPING_IDLE_MS, false);
      tell(on);
    },
    [tell],
  );
  useEffect(() => () => setTyping(false), [setTyping]);

  const events = fromServer ?? local;
  const typingIds = useMemo(() => {
    const others = [...typingNow, ...localTyping].filter((id) => id !== meId);
    return meTyping ? [...others, meId] : others;
  }, [typingNow, localTyping, meTyping, meId]);

  return { events, typingIds, send, setTyping };
}
