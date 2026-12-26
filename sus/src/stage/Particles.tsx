"use client";

import { useEffect, useRef } from "react";
import { BURST_EVENT, type BurstDetail, type BurstKind } from "./control";

type Bit = {
  kind: BurstKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  color: string;
  life: number;
};

const COLORS: Record<BurstKind, string[]> = {
  confetti: ["#f0442e", "#ffb732", "#fff0d6", "#2fb59b", "#ff8f7a"],
  fluff: ["#f0442e", "#c92f1d", "#ff7a5e"],
  ballots: ["#fff0d6", "#f3dfbd"],
};
const MAX_BITS = 260;

/** One canvas for every burst. The loop only runs while something is falling. */
export function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let bits: Bit[] = [];
    let frame = 0;
    let last = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * ratio;
      canvas.height = window.innerHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const bit of bits) {
        const gravity = bit.kind === "fluff" ? 900 : 520;
        const drag = bit.kind === "fluff" ? 0.985 : 0.965;
        bit.vy = (bit.vy + gravity * dt) * drag;
        bit.vx *= drag;
        bit.x += bit.vx * dt + Math.sin(bit.flip) * (bit.kind === "fluff" ? 0 : 0.9);
        bit.y += bit.vy * dt;
        bit.angle += bit.spin * dt;
        bit.flip += bit.flipSpeed * dt;
        bit.life -= dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, bit.life * 2));
        ctx.translate(bit.x, bit.y);
        ctx.rotate(bit.angle);
        ctx.fillStyle = bit.color;
        if (bit.kind === "fluff") {
          ctx.beginPath();
          ctx.ellipse(0, 0, bit.size, bit.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Paper tumbling: squash one axis as it flips.
          ctx.scale(1, Math.max(0.12, Math.abs(Math.cos(bit.flip))));
          ctx.fillRect(-bit.size / 2, -bit.size * 0.32, bit.size, bit.size * 0.64);
        }
        ctx.restore();
      }
      bits = bits.filter((bit) => bit.life > 0 && bit.y < window.innerHeight + 40);
      if (bits.length > 0) {
        frame = requestAnimationFrame(draw);
      } else {
        frame = 0;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    const burst = (event: Event) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const { kind, x, y, amount, colors } = (event as CustomEvent<BurstDetail>).detail;
      const palette = colors ?? COLORS[kind];
      for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const force = kind === "fluff" ? 120 + Math.random() * 420 : 260 + Math.random() * 760;
        bits.push({
          kind,
          x: x + (Math.random() - 0.5) * 24,
          y: y + (Math.random() - 0.5) * 24,
          vx: Math.cos(angle) * force,
          vy: Math.sin(angle) * force * 0.8 - (kind === "fluff" ? 160 : 60),
          size: kind === "fluff" ? 3 + Math.random() * 6 : 8 + Math.random() * 10,
          angle: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 9,
          flip: Math.random() * Math.PI,
          flipSpeed: 4 + Math.random() * 8,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: kind === "fluff" ? 0.6 + Math.random() * 0.5 : 2.6 + Math.random() * 2,
        });
      }
      if (bits.length > MAX_BITS) bits = bits.slice(-MAX_BITS);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener(BURST_EVENT, burst);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener(BURST_EVENT, burst);
    };
  }, []);

  return (
    <canvas ref={ref} aria-hidden className="z-front pointer-events-none fixed inset-0 h-full w-full" />
  );
}
