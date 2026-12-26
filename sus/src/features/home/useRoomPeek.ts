"use client";

import { useQueries, type RequestForQueries } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { LIMITS, type RoomPeek } from "../../../convex/game/types";

export type Peek =
  | { state: "typing"; missing: number }
  | { state: "looking" }
  | { state: "none" }
  /** The server did not answer. Joining may still work. */
  | { state: "unknown" }
  | { state: "found"; room: RoomPeek };

/** Letters from whatever was typed or pasted, the whole invite link included. */
export function readCode(raw: string): string {
  const link = raw.match(/\/room\/([a-z]{4})(?![a-z])/i);
  return (link ? link[1] : raw.normalize("NFD").replace(/[^a-z]/gi, "")).slice(0, LIMITS.codeLength).toUpperCase();
}

/** Live look at a room from outside. An error here must not take the page down. */
export function useRoomPeek(code: string): Peek {
  const complete = code.length === LIMITS.codeLength;
  const queries = useMemo((): RequestForQueries => {
    if (!complete) return {};
    return { peek: { query: api.game.api.peek, args: { code } } };
  }, [complete, code]);
  const result = useQueries(queries).peek as RoomPeek | null | undefined | Error;
  if (!complete) return { state: "typing", missing: LIMITS.codeLength - code.length };
  if (result === undefined) return { state: "looking" };
  if (result === null) return { state: "none" };
  if (result instanceof Error) return { state: "unknown" };
  return { state: "found", room: result };
}
