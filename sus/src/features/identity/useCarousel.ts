"use client";

import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent } from "react";

const STIFFNESS = 190;
const DAMPING = 21;
/** How far one step travels, as a share of the puppet in the light. */
const FIRST_STEP = 0.72;
const NEXT_STEP = 0.46;
const DRAG_SLOP = 6;

const wrap = (offset: number, count: number) => offset - count * Math.round(offset / count);

/**
 * Where a puppet stands, `offset` places away from the light. Pure, so the
 * server can place the troupe before any script runs.
 */
export function placeOf(offset: number): CSSProperties {
  const away = Math.abs(offset);
  const near = Math.min(away, 1);
  const far = Math.max(away - 1, 0);
  // Items sit with their left edge on the middle of the row, hence the -50.
  const x = Math.sign(offset) * (near * FIRST_STEP + far * NEXT_STEP) * 100 - 50;
  const y = near * 13 + Math.min(far, 2) * 4;
  const scale = 1 - near * 0.4 - Math.min(far, 3) * 0.035;
  // The row closes on itself behind the wings, out of sight.
  const opacity = Math.max(0, Math.min(1, 7.5 - away));
  return {
    transform: `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`,
    opacity: Number(opacity.toFixed(3)),
    zIndex: 40 - Math.round(away * 2),
    visibility: opacity <= 0 ? "hidden" : "visible",
  };
}

/**
 * An endless row on a spring. It writes straight to the elements, because a
 * drag at 120 Hz has no business re-rendering sixteen puppets.
 */
export function useCarousel({
  count,
  index,
  onPick,
  onNotch,
}: {
  count: number;
  index: number;
  onPick: (index: number) => void;
  /** A new puppet crossed the middle during a drag. */
  onNotch?: () => void;
}) {
  const items = useRef<(HTMLElement | null)[]>([]);
  const motion = useRef({ at: index, to: index, speed: 0, frame: 0, last: 0 });
  const drag = useRef<{ id: number; x: number; from: number; step: number; moved: boolean; time: number } | null>(null);
  const swallowClick = useRef(false);

  const paint = useCallback(() => {
    const { at } = motion.current;
    items.current.forEach((el, i) => {
      if (el) Object.assign(el.style, placeOf(wrap(i - at, count)));
    });
  }, [count]);

  const settle = useCallback(() => {
    const m = motion.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      m.at = m.to;
      m.speed = 0;
      paint();
      return;
    }
    if (m.frame) return;
    m.last = performance.now();
    const step = (now: number) => {
      // Fixed substeps keep the spring stable on a slow frame.
      let left = Math.min((now - m.last) / 1000, 0.064);
      m.last = now;
      while (left > 0) {
        const dt = Math.min(left, 0.008);
        m.speed += (STIFFNESS * (m.to - m.at) - DAMPING * m.speed) * dt;
        m.at += m.speed * dt;
        left -= dt;
      }
      const done = Math.abs(m.to - m.at) < 0.001 && Math.abs(m.speed) < 0.01;
      if (done) {
        m.at = m.to;
        m.speed = 0;
      }
      paint();
      m.frame = done ? 0 : requestAnimationFrame(step);
    };
    m.frame = requestAnimationFrame(step);
  }, [paint]);

  const halt = useCallback(() => {
    cancelAnimationFrame(motion.current.frame);
    motion.current.frame = 0;
  }, []);

  // Travel the short way round to whatever is chosen now.
  useEffect(() => {
    const m = motion.current;
    m.to = m.to + wrap(index - m.to, count);
    if (!drag.current && m.to !== m.at) settle();
  }, [index, count, settle]);

  useEffect(() => halt, [halt]);

  const release = (event: PointerEvent<HTMLElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    drag.current = null;
    if (!held.moved) return;
    const m = motion.current;
    // A flick carries on; a slow drag lands on the nearest one.
    m.speed = performance.now() - held.time > 90 ? 0 : Math.max(-14, Math.min(14, m.speed));
    m.to = Math.round(m.at + m.speed * 0.16);
    settle();
    onPick(((m.to % count) + count) % count);
  };

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      swallowClick.current = false;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const width = items.current.find(Boolean)?.offsetWidth ?? 200;
      drag.current = {
        id: event.pointerId,
        x: event.clientX,
        from: motion.current.at,
        step: width * 0.6,
        moved: false,
        time: performance.now(),
      };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const held = drag.current;
      if (!held || held.id !== event.pointerId) return;
      const distance = event.clientX - held.x;
      if (!held.moved) {
        if (Math.abs(distance) < DRAG_SLOP) return;
        held.moved = true;
        swallowClick.current = true;
        halt();
        held.from = motion.current.at + distance / held.step;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const m = motion.current;
      const now = performance.now();
      const next = held.from - distance / held.step;
      const dt = Math.max((now - held.time) / 1000, 0.004);
      m.speed = m.speed * 0.6 + ((next - m.at) / dt) * 0.4;
      held.time = now;
      if (Math.round(next) !== Math.round(m.at)) onNotch?.();
      m.at = next;
      paint();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClickCapture(event: { preventDefault: () => void; stopPropagation: () => void }) {
      // The finger was dragging, not choosing.
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  const itemRef = (i: number) => (el: HTMLElement | null) => {
    items.current[i] = el;
  };

  return { handlers, itemRef };
}
