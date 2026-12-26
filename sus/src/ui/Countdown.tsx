"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { playSfx } from "@/director/audio";
import { serverNow, useClockEpoch } from "@/director/clock";
import { cn } from "@/lib/cn";

type CountdownProps = {
  startedAt: number;
  endsAt: number;
  className?: string;
  /** Ticks through the last five seconds. */
  audible?: boolean;
};

const secondsUntil = (endsAt: number) => Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));

/**
 * The only thing that re-renders with the clock, so keep it a leaf. A new
 * deadline mounts a new dial, and so does setting the clock.
 */
export function Countdown(props: CountdownProps) {
  const clock = useClockEpoch();
  return <Dial key={`${props.startedAt}-${props.endsAt}-${clock}`} {...props} />;
}

function Dial({ startedAt, endsAt, className, audible = true }: CountdownProps) {
  const [left, setLeft] = useState(() => secondsUntil(endsAt));
  // The ring drains in CSS; a negative delay starts it from the right spot.
  const [delay] = useState(() => startedAt - serverNow());

  useEffect(() => {
    let previous = Infinity;
    const timer = setInterval(() => {
      const seconds = secondsUntil(endsAt);
      setLeft(seconds);
      if (audible && seconds > 0 && seconds <= 5 && seconds < previous) {
        playSfx(seconds <= 3 ? "tickUrgent" : "tick");
      }
      previous = seconds;
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt, audible]);

  const urgent = left <= 10;
  const text = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : String(left);

  return (
    <div
      role="timer"
      aria-label={`${left} segundos`}
      className={cn("relative grid size-14 shrink-0 place-items-center", className)}
    >
      <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r="17" fill="var(--color-ink)" stroke="var(--color-backstage-high)" strokeWidth="4" />
        <circle
          cx="20"
          cy="20"
          r="17"
          fill="none"
          pathLength={1}
          strokeDasharray="1"
          strokeWidth="4"
          stroke={urgent ? "var(--color-tomato)" : "var(--color-tungsten)"}
          className="dial-ring"
          style={
            {
              animation: `countdown-drain ${endsAt - startedAt}ms linear ${delay}ms both`,
              // Reduced motion steps once a second instead of draining.
              "--gone": 1 - Math.min(1, (left * 1000) / (endsAt - startedAt)),
            } as CSSProperties
          }
        />
      </svg>
      <span className={cn("display relative text-2xl tabular-nums", left >= 60 && "text-xl", urgent && "text-blush")}>
        {text}
      </span>
    </div>
  );
}
