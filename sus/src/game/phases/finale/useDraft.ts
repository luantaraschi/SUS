"use client";

import { useEffect, useRef } from "react";

/** The clock closes the phase on its own, so what is on screen is handed in just before. */
export const LAST_CALL_MS = 900;
const DRAFT_MS = 120;

/** Sends the newest text at most every DRAFT_MS, one request at a time. */
export function useDraft(send: (text: string) => Promise<unknown>) {
  const state = useRef({ latest: "", sent: "", busy: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const sender = useRef(send);
  useEffect(() => {
    sender.current = send;
  });
  useEffect(() => {
    const current = state.current;
    return () => clearTimeout(current.timer);
  }, []);

  return (text: string) => {
    const current = state.current;
    current.latest = text;
    const flush = async () => {
      current.timer = undefined;
      if (current.latest === current.sent) return;
      current.busy = true;
      current.sent = current.latest;
      await sender.current(current.sent);
      current.busy = false;
      if (current.latest !== current.sent) current.timer = setTimeout(flush, DRAFT_MS);
    };
    if (!current.busy && current.timer === undefined) current.timer = setTimeout(flush, DRAFT_MS);
  };
}
