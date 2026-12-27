import type { ReactNode } from "react";
import type { FaceId } from "../../../convex/game/orders";

const INK = "var(--color-ink)";
const CREAM = "var(--color-paper)";
const line = { fill: "none", stroke: INK, strokeWidth: 6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const dots = (
  <>
    <circle cx="33" cy="44" r="6" fill={INK} />
    <circle cx="67" cy="44" r="6" fill={INK} />
  </>
);
const wide = (
  <>
    <circle cx="32" cy="42" r="13" fill={CREAM} />
    <circle cx="68" cy="42" r="13" fill={CREAM} />
    <circle cx="32" cy="42" r="5" fill={INK} />
    <circle cx="68" cy="42" r="5" fill={INK} />
  </>
);
const shut = <path d="M22 45q10 9 20 0M58 45q10 9 20 0" {...line} />;
/** Lids halfway down, looking to the side. */
const half = (
  <>
    <path d="M20 42h24a12 12 0 0 1-24 0zM56 42h24a12 12 0 0 1-24 0z" fill={CREAM} />
    <circle cx="37" cy="46" r="4.5" fill={INK} />
    <circle cx="73" cy="46" r="4.5" fill={INK} />
    <path d="M19 41h26M55 41h26" {...line} />
  </>
);
const star = (x: number) => <path key={x} d={`M${x} 28l4.5 9.5 10.5 1.2-7.8 7 2.2 10.3-9.4-5.2-9.4 5.2 2.2-10.3-7.8-7 10.5-1.2z`} fill={CREAM} />;

/** Big shapes, few of them: it is read from the other side of the table. */
const FEATURES: Record<FaceId, { felt: string; art: ReactNode }> = {
  shock: { felt: "tungsten", art: <>{wide}<path d="M20 20q12-8 22-2M58 18q12-6 22 2" {...line} /><ellipse cx="50" cy="74" rx="10" ry="13" fill={INK} /></> },
  grin: { felt: "tungsten", art: <>{dots}<rect x="24" y="60" width="52" height="19" rx="8" fill={CREAM} stroke={INK} strokeWidth="5" /><path d="M37 61v17M50 61v17M63 61v17M25 69.5h50" stroke={INK} strokeWidth="3" /></> },
  pout: { felt: "blush", art: <>{dots}<path d="M24 31l16 4M76 31l-16 4" {...line} /><path d="M43 62q14 2 6 9 9 6-6 10" {...line} /></> },
  cry: { felt: "mint", art: <><path d="M22 46q10-9 20 0M58 46q10-9 20 0M22 34l14-7M78 34l-14-7" {...line} /><path d="M27 54q-7 11 0 15 7-4 0-15zM73 54q-7 11 0 15 7-4 0-15z" fill={CREAM} /><path d="M37 80q13-13 26 0" {...line} /></> },
  disgust: { felt: "mint", art: <>{half}<path d="M28 68q7-8 14 0t14 0 14 0" {...line} /><path d="M46 71q0 17 9 17t9-17q-5 3-9-1-4-3-9 1z" fill="var(--color-blush)" stroke={INK} strokeWidth="4" /></> },
  anger: { felt: "tomato", art: <>{dots}<path d="M20 26l22 11M80 26l-22 11" {...line} strokeWidth="8" /><path d="M32 78q18-15 36 0" {...line} /></> },
  sleepy: { felt: "sand", art: <>{shut}<ellipse cx="50" cy="71" rx="7" ry="8" fill={INK} /><path d="M70 12h12L70 26h12" {...line} strokeWidth="5" /></> },
  smug: { felt: "blush", art: <>{half}<path d="M34 70q18 11 34-6" {...line} /></> },
  dreamy: { felt: "tomato", art: <>{star(31)}{star(69)}<path d="M32 67q18 19 36 0z" fill={INK} stroke={INK} strokeWidth="5" strokeLinejoin="round" /></> },
  brow: { felt: "tungsten", art: <>{dots}<path d="M22 32h20M58 21q10-11 22-2" {...line} strokeWidth="8" /><path d="M36 73h26" {...line} /></> },
};

/** A paper mask a puppet holds up at "já!". The words come from `FACES`. */
export function FaceMask({ face, className }: { face: FaceId; className?: string }) {
  const { felt, art } = FEATURES[face];
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <circle cx="50" cy="50" r="48" fill={`var(--color-${felt})`} />
      <circle cx="50" cy="50" r="43.5" fill="none" stroke={CREAM} strokeOpacity="0.55" strokeWidth="1.8" strokeDasharray="5 4" />
      {art}
    </svg>
  );
}
