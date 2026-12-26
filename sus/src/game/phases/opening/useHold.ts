"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { playSfx } from "@/director/audio";
import { buzz } from "@/stage";

type Mode = "closed" | "held" | "latched";

/** How far the finger may drift off the target before it counts as letting go. */
const SLACK_PX = 48;
/** Long enough for the card to be up and read at a glance. */
const PEEKED_MS = 450;
const TAP_MS = 260;

/**
 * Hold to open, let go to close: pointer, keyboard, and a latch for whoever
 * cannot hold. Nothing here knows the role, so gesture, timing, sound and
 * vibration are the same for the whole table.
 *
 * With `tapMs`, a short tap leaves it open for that long instead of closing.
 */
export function useHold({ tapMs = 0 }: { tapMs?: number } = {}) {
  const [mode, setMode] = useState<Mode>("closed");
  const [peeked, setPeeked] = useState(false);
  /** Goes up when somebody taps instead of holding. */
  const [taps, setTaps] = useState(0);
  const current = useRef<Mode>("closed");
  const pointer = useRef<number | null>(null);
  const openedAt = useRef(0);
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = mode !== "closed";

  const change = useCallback((next: Mode) => {
    const before = current.current;
    if (before === next) return;
    clearTimeout(linger.current);
    current.current = next;
    setMode(next);
    if (before === "closed") {
      openedAt.current = performance.now();
      playSfx("envelopeOpen");
      buzz(14);
    } else if (next === "closed") {
      playSfx("envelopeClose");
      if (before === "held" && performance.now() - openedAt.current < PEEKED_MS) setTaps((count) => count + 1);
    }
  }, []);

  const letGo = useCallback(() => {
    pointer.current = null;
    if (current.current !== "held") return;
    if (tapMs > 0 && performance.now() - openedAt.current < TAP_MS) {
      change("latched");
      linger.current = setTimeout(() => change("closed"), tapMs);
    } else {
      change("closed");
    }
  }, [change, tapMs]);

  const toggle = useCallback(() => change(current.current === "closed" ? "latched" : "closed"), [change]);

  useEffect(() => () => clearTimeout(linger.current), []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setPeeked(true), PEEKED_MS);
    // An open card never stays behind in an unattended window.
    const close = () => {
      pointer.current = null;
      change("closed");
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") close();
    };
    window.addEventListener("blur", close);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("blur", close);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [open, change]);

  // React listens to touchstart passively, and iOS only drops the long-press
  // magnifier and the text selection when the default is really prevented.
  const ref = useCallback((el: HTMLButtonElement | null) => {
    if (!el) return;
    const stop = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, []);

  const bind = {
    ref,
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || pointer.current !== null) return;
      // Latched: this press is the one that shuts it.
      if (current.current === "latched") return change("closed");
      pointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      change("held");
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerId !== pointer.current) return;
      const box = event.currentTarget.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      const isOff =
        x < box.left - SLACK_PX || x > box.right + SLACK_PX || y < box.top - SLACK_PX || y > box.bottom + SLACK_PX;
      if (isOff) letGo();
    },
    onPointerUp(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerId === pointer.current) letGo();
    },
    onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerId === pointer.current) letGo();
    },
    onLostPointerCapture(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerId === pointer.current) letGo();
    },
    onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
      if (event.key === "Escape") return change("closed");
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) change(current.current === "latched" ? "closed" : "held");
    },
    onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      letGo();
    },
    onBlur: letGo,
    /** Only assistive tech gets here without a pointer or a key first. */
    onClick(event: { detail: number }) {
      if (event.detail === 0) toggle();
    },
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  };

  return { open, latched: mode === "latched", peeked, taps, toggle, bind };
}
