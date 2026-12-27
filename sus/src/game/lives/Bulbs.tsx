import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import css from "./bulbs.module.css";

/** One bulb in its own units. The font size of the parent decides how big it is on screen. */
const WIDE = 24;
const TALL = 34;
const STEP = 28;

const GLASS =
  "M12 1.5C6 1.5 1.8 6 1.8 11.6c0 4 2.2 6.4 4.2 8.8 1.2 1.5 1.6 2.6 1.8 4.1h8.4c.2-1.5.6-2.6 1.8-4.1 2-2.4 4.2-4.8 4.2-8.8C22.2 6 18 1.5 12 1.5Z";
/** What is left in the socket, so that a lost life has another outline and not only another colour. */
const STUMP =
  "M2.3 14.4 2.7 8.2 6.3 15 8.3 11.6 11.2 16.6 14.7 11 16.5 15.6 20.9 7.2 21.7 14.4c-.7 2.3-2.1 4.2-3.7 6-1.2 1.5-1.6 2.6-1.8 4.1H7.800c-.2-1.5-.6-2.6-1.8-4.1-1.6-1.8-3-3.7-3.7-6Z";
/** Where each splinter flies and how much it turns, in units of the drawing. */
const SPLINTERS = [
  [-21, -12, -220, "M2 12 6 4l3 7Z"],
  [-10, -26, 160, "M7 3l7-1.5L9 10Z"],
  [6, -29, -190, "M12 2l6 3-6 5Z"],
  [20, -17, 230, "M17 4l5 8-7-2Z"],
  [25, 1, 170, "M14 9l7 4-6 4Z"],
  [-24, 5, -160, "M3 11l7-1-3 7Z"],
  [-4, -14, 260, "M9 6l3 4-4 1Z"],
  [12, -8, -260, "M13 6l3 3-3 2Z"],
] as const;

/** Lives as stage bulbs: lit while they last, a jagged stump once they are gone. */
export function Bulbs({
  left,
  total,
  popping = false,
  className,
}: {
  left: number;
  total: number;
  /** Plays the burst of the bulb that has just gone, once. */
  popping?: boolean;
  className?: string;
}) {
  const id = useId();
  const count = Math.max(total, left);
  const width = STEP * count - (STEP - WIDE);
  return (
    <svg
      role="img"
      aria-label={left === 0 ? "sem vidas" : left === 1 ? "1 vida" : `${left} vidas`}
      viewBox={`0 0 ${width} ${TALL}`}
      style={{ width: `${((width / TALL) * 1.1).toFixed(3)}em` }}
      className={cn("h-[1.1em] shrink-0 overflow-visible", className)}
    >
      <defs>
        <radialGradient id={`${id}glass`} cx="0.45" cy="0.42" r="0.66">
          <stop offset="0" stopColor="#fffbe9" />
          <stop offset="0.38" stopColor="#ffd873" />
          <stop offset="1" stopColor="#ee9414" />
        </radialGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#ffc24a" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#ffb732" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffb732" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}flash`}>
          <stop offset="0" stopColor="#fffbe9" />
          <stop offset="0.3" stopColor="#ffe3a0" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffb732" stopOpacity="0" />
        </radialGradient>
      </defs>
      {Array.from({ length: count }, (_, index) => (
        <g key={index} transform={`translate(${index * STEP} 0)`}>
          {index < left ? (
            <>
              {/* The last one left does not sound too sure of itself. */}
              <circle cx="12" cy="12" r="22" fill={`url(#${id}glow)`} className={cn(left === 1 && "animate-lamp")} />
              <path d={GLASS} fill={`url(#${id}glass)`} stroke="#b8760c" strokeWidth="1.4" />
              <path d="M9.4 24 8.2 13.5l2 3 1.8-3.6 1.8 3.6 2-3L14.6 24" fill="none" stroke="#c4680a" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M5 10.5C5.3 7.5 7 5.5 9.3 4.7" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d={GLASS} fill="none" stroke="#a58877" strokeWidth="1.2" strokeDasharray="1.5 2.6" opacity="0.55" />
              <path d={STUMP} fill="#2a161b" stroke="#a58877" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M10.2 24.5 9.6 20M13.8 24.5l.6-3" fill="none" stroke="#a58877" strokeWidth="1.1" strokeLinecap="round" />
            </>
          )}
          <path d="M7.6 24.5h8.8v5.2a1.5 1.5 0 0 1-1.5 1.5h-.6L13.2 33h-2.4l-1.1-1.8h-.6a1.5 1.5 0 0 1-1.5-1.5Z" fill={index < left ? "#c79a5b" : "#8a6d5e"} />
          <path d="M7.2 26.8h9.6M7.2 29.2h9.6" stroke="#4a2c20" strokeWidth="0.9" />
          {popping && index === left ? (
            <g aria-hidden>
              <path d={GLASS} fill="#fffbe9" className={css.ghost} />
              <circle cx="12" cy="12" r="26" fill={`url(#${id}flash)`} className={css.flash} />
              {SPLINTERS.map(([x, y, turn, shape]) => (
                <path key={shape} d={shape} fill="#ffe3a0" className={css.splinter} style={{ "--x": `${x}px`, "--y": `${y}px`, "--turn": `${turn}deg` } as CSSProperties} />
              ))}
            </g>
          ) : null}
        </g>
      ))}
    </svg>
  );
}
