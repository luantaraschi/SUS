import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ReactionId, ThrowId } from "./catalog";
import css from "./social.module.css";

/**
 * Felt patches, drawn as the puppet workshop would cut them: a thick edge, wool
 * fibre from the same texture as every other piece, a running stitch and light
 * from the upper left. <FeltDefs> must be on the page once.
 */
export function FeltDefs() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        <pattern id="felt-fibre" width="46" height="46" patternUnits="userSpaceOnUse">
          <image href="/art/texture/felt.webp" width="46" height="46" />
        </pattern>
        <radialGradient id="felt-light" cx="0.3" cy="0.18" r="0.95">
          <stop offset="0" stopColor="#fff0d6" stopOpacity="0.34" />
          <stop offset="0.5" stopColor="#fff0d6" stopOpacity="0" />
          <stop offset="1" stopColor="#1a0f12" stopOpacity="0.34" />
        </radialGradient>
      </defs>
    </svg>
  );
}

const INK = "#1a0f12";
const PAPER = "#fff0d6";
const MOUTH = "#4a0d15";
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

function Patch({ d, fill, edge, stitch }: { d: string; fill: string; edge: string; stitch?: string }) {
  return (
    <>
      <path d={d} fill={edge} transform="translate(0 2.6)" />
      <path d={d} fill={fill} />
      <path d={d} fill="url(#felt-fibre)" />
      <path d={d} fill="url(#felt-light)" />
      {stitch ? (
        <path d={stitch} fill="none" stroke={PAPER} strokeOpacity="0.62" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="3 2.6" />
      ) : null}
    </>
  );
}

function ButtonEye({ x, y, r = 6.5, look = 0 }: { x: number; y: number; r?: number; look?: number }) {
  return (
    <>
      <circle cx={x} cy={y + 0.9} r={r} fill={INK} opacity="0.35" />
      <circle cx={x} cy={y} r={r} fill={PAPER} />
      <circle cx={x + look} cy={y} r={r * 0.5} fill={INK} />
      <circle cx={x + look - r * 0.16} cy={y - r * 0.18} r={r * 0.14} fill={PAPER} />
    </>
  );
}

const line = { fill: "none", stroke: INK, strokeWidth: 3.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const HEAD = disc(32, 31, 27);
const HEAD_STITCH = disc(32, 31, 23.6);

const HEART = "M32 56C12 42 4 31 6.5 20.5 9 9.5 24 7 32 19 40 7 55 9.5 57.5 20.5 60 31 52 42 32 56z";
const HEART_STITCH = "M32 51C16 39.5 8.5 30.5 10.4 21.8 12.5 13 25 11.5 32 24.5 39 11.5 51.5 13 53.6 21.8 55.5 30.5 48 39.5 32 51z";
const MITTEN = "M8 40V27C1.5 27.5-1.5 20 2 16.5 5 13.7 8.5 16 9.5 18.5V11C9.5 1.5 27 1.5 27 11V40z";
const EGG = "M32 6C44 6 53 25 53 38 53 50 44 58 32 58 20 58 11 50 11 38 11 25 20 6 32 6z";
const EGG_STITCH = "M32 10.5C41.5 10.5 49 27 49 38 49 47.5 42 54 32 54 22 54 15 47.5 15 38 15 27 22.5 10.5 32 10.5z";

function Mitten({ fill, edge, className, transform }: { fill: string; edge: string; className: string; transform: string }) {
  return (
    <g transform={transform}>
      <g className={className}>
        <Patch d={MITTEN} fill={fill} edge={edge} stitch="M12.5 33V11.5C12.5 5.5 24 5.5 24 11.5V33" />
        <path d="M5.5 36.5h24v9.5h-24z" fill="#a81e2b" />
        <path d="M5.5 36.5h24v9.5h-24z" fill="url(#felt-fibre)" />
        <path d="M8 41.2h19" stroke={PAPER} strokeOpacity="0.7" strokeWidth="1.3" strokeDasharray="3 2.6" />
      </g>
    </g>
  );
}

const Clap = (
  <>
    <Mitten className={css.clapLeft} fill="#ffb732" edge="#b8760c" transform="translate(3 17) rotate(-6 16 40)" />
    <Mitten className={css.clapRight} fill="#ff8f7a" edge="#a82618" transform="translate(61 17) scale(-1 1) rotate(-6 16 40)" />
    <path d="M32 3v7M18.5 6.5l3.2 5.8M45.5 6.5l-3.2 5.8" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
  </>
);

const Laugh = (
  <>
    <Patch d={HEAD} fill="#ffb732" edge="#b8760c" stitch={HEAD_STITCH} />
    <path d="M14.5 25.5q5.5-8 11 0M38.5 25.5q5.5-8 11 0" {...line} />
    <path d="M15.5 33.5h33c0 11-7 17.5-16.5 17.5S15.5 44.5 15.5 33.5z" fill={MOUTH} />
    <path d="M19 33.5h26v2.5c0 1.8-1.2 2.8-3 2.8H22c-1.8 0-3-1-3-2.8z" fill={PAPER} />
    <path d="M23.5 48.2c2-4.7 15-4.7 17 0-2.3 1.8-5.2 2.8-8.5 2.8s-6.2-1-8.5-2.8z" fill="#ff8f7a" />
  </>
);

const REACTION_ART: Record<ReactionId, ReactNode> = {
  clap: Clap,
  laugh: Laugh,
  shock: (
    <>
      <Patch d={HEAD} fill="#ff8f7a" edge="#a82618" stitch={HEAD_STITCH} />
      <path d="M14.5 13.5q5-4 9.5-2M49.5 13.5q-5-4-9.5-2" {...line} strokeWidth="3" />
      <ButtonEye x={21.5} y={25} r={8} />
      <ButtonEye x={42.5} y={25} r={8} />
      <ellipse cx="32" cy="45" rx="6.5" ry="8.5" fill={MOUTH} />
      <ellipse cx="32" cy="49.5" rx="4" ry="3" fill="#f0442e" />
    </>
  ),
  doubt: (
    <>
      <Patch d={HEAD} fill="#d9bf9d" edge="#8d7350" stitch={HEAD_STITCH} />
      <ButtonEye x={21.5} y={29} r={7.5} look={3} />
      <ButtonEye x={43} y={28} r={7.5} look={3} />
      {/* Heavy lids, one of them not buying it. */}
      <path d="M12.5 28.5a9 9 0 0 1 18 0z" fill="#b3946a" />
      <path d="M34 25.5a9 9 0 0 1 18-2z" fill="#b3946a" />
      <path d="M12.5 28.5h18M34 25.6l18-2.2" {...line} strokeWidth="2.8" />
      <path d="M35.5 14.5q7-6 15-2" {...line} />
      <path d="M24 47q8-5.5 16.5-1.5" {...line} />
    </>
  ),
  heart: <Patch d={HEART} fill="#f0442e" edge="#a82618" stitch={HEART_STITCH} />,
  lie: (
    <>
      <Patch d={disc(24, 33, 21)} fill="#cf9254" edge="#7d4a1f" stitch={disc(24, 33, 17.8)} />
      <ButtonEye x={16} y={26} r={5.4} look={2} />
      <ButtonEye x={30} y={25} r={5.4} look={2} />
      <path d="M10.5 17.5q5-3.5 9.5-.5M26 16.5q5-3.5 9 .5" {...line} strokeWidth="2.8" />
      <path d="M14 43q8 6 17 1" {...line} />
      <Patch
        d="M24 31.5C30 29 50 21.5 57.5 20.5 62.5 20 64 26 59.5 28 52 31 34 37.5 27.5 39.5 22 41 19.5 33.5 24 31.5z"
        fill="#e2572f"
        edge="#8f2413"
        stitch="M27 35.5 57 24.3"
      />
    </>
  ),
};

const THROW_ART: Record<Exclude<ThrowId, "tomato">, ReactNode> = {
  egg: (
    <>
      <Patch d={EGG} fill="#fbe3c0" edge="#c49a66" />
      <path d={EGG_STITCH} fill="none" stroke="#b98a55" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="3 2.6" />
      <g fill="#c98f58" opacity="0.7">
        <circle cx="25" cy="24" r="1.7" />
        <circle cx="39" cy="33" r="2.1" />
        <circle cx="28" cy="43" r="1.5" />
        <circle cx="37" cy="18" r="1.2" />
      </g>
    </>
  ),
  flower: (
    <>
      <path d="M32 30c1 10 0 20-3 30" fill="none" stroke="#59602a" strokeWidth="5" strokeLinecap="round" />
      <Patch d="M30 50c-4-9-14-9-18-6 4 7 12 9 18 6z" fill="#7b8238" edge="#4b5121" />
      {[0, 72, 144, 216, 288].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 32 24)`}>
          <Patch d="M32 25C22 18 23 3 32 3s10 15 0 22z" fill="#ff8f7a" edge="#d15a47" stitch="M32 20V8" />
        </g>
      ))}
      <Patch d={disc(32, 24, 7.5)} fill="#ffb732" edge="#b8760c" />
    </>
  ),
  applause: Clap,
  mock: Laugh,
};

export function ReactionArt({ id, className }: { id: ReactionId; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={cn("block overflow-visible", className)}>
      {REACTION_ART[id]}
    </svg>
  );
}

export function ThrowArt({ id, className }: { id: ThrowId; className?: string }) {
  if (id === "tomato") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
      <img src="/art/props/tomate.webp" alt="" draggable={false} className={cn("block object-contain", className)} />
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={cn("block overflow-visible", className)}>
      {THROW_ART[id]}
    </svg>
  );
}

/** What is left on the puppet's face. */
export function SplatArt({ id, className }: { id: "tomato" | "egg"; className?: string }) {
  if (id === "tomato") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
      <img src="/art/props/tomate-splat.webp" alt="" draggable={false} className={cn("block object-contain", className)} />
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={cn("block overflow-visible", className)}>
      <Patch
        d="M22 30C28 12 45 20 54 13 68 4 84 20 80 34 78 43 93 48 88 61 84 72 74 66 71 74 70 82 72 94 65 94 57 94 61 80 56 75 50 70 45 77 43 84 41 91 33 90 34 82 35 74 27 74 20 69 8 60 19 48 18 42 17 38 20 36 22 30z"
        fill="#fff6e6"
        edge="#d8bd93"
      />
      <Patch d={disc(50, 43, 17)} fill="#ffb732" edge="#b8760c" stitch={disc(50, 43, 13.5)} />
      <path d="M55 57C56 64 54 74 58 76 63 77 62 66 62 54z" fill="#ffb732" />
      <Patch d="M17 21l10-9 3 9-6 7z" fill="#fbe3c0" edge="#c49a66" />
      <Patch d="M77 76l9-3 2 9-8 3z" fill="#fbe3c0" edge="#c49a66" />
    </svg>
  );
}
