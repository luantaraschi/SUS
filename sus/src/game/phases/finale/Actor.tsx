"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import type { PublicPlayer } from "../../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet, type PuppetProps } from "@/stage";

const TRAVEL = { type: "spring", stiffness: 190, damping: 26, mass: 0.9 } as const;

/**
 * Same puppet as <CastMember> (same `layoutId`, same `data-player-id`), but the
 * whole box travels, size included: here the camera walks up to a face, and a
 * position-only layout would snap to the new size.
 */
export function Actor({
  player,
  children,
  className,
  ...puppet
}: { player: PublicPlayer; children?: ReactNode; className?: string } & Pick<
  PuppetProps,
  "pose" | "eager" | "idle" | "talking" | "sizes"
>) {
  return (
    <m.div
      layoutId={`cast-${player.id}`}
      layout
      transition={TRAVEL}
      data-player-id={player.id}
      className={cn("relative aspect-square w-full", className)}
    >
      <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} {...puppet} />
      {children}
    </m.div>
  );
}

/** Where the rope leaves the bottom edge of cruzeta.webp, in % of its width. */
const ROPES = [10.8, 21.3, 83, 87.4];

/**
 * The marionette control above a caught impostor. Render it before the puppet,
 * inside the same square: the ropes run on behind the head.
 */
export function Strings({ drop = true, className }: { drop?: boolean; className?: string }) {
  return (
    <m.div
      aria-hidden
      initial={drop ? { y: "-120%", rotate: -7 } : false}
      animate={{ y: 0, rotate: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 15, mass: 0.7 }}
      className={cn("pointer-events-none absolute bottom-[86%] left-1/2 w-[62%] origin-top -translate-x-1/2", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img src="/art/props/cruzeta.webp" alt="" width={512} height={512} className="block w-full" />
      {ROPES.map((left) => (
        <span
          key={left}
          className="absolute top-full h-[140%] w-[1.7%] bg-[repeating-linear-gradient(160deg,#c9c53a_0_3px,#6f7d0c_3px_5px)]"
          style={{ left: `${left}%`, marginTop: "-1px" }}
        />
      ))}
    </m.div>
  );
}

const POOL = "radial-gradient(closest-side, rgb(198 244 50 / 0.42), transparent)";
const BEAM = "absolute inset-y-0 left-1/2 w-[min(100%,84rem)] -translate-x-1/2";
// Browsers drop a gradient with min() in its size, so the box is what gets capped.
const TINT = "radial-gradient(50% 90% at 50% 104%, rgb(198 244 50 / 0.9), rgb(198 244 50 / 0.42) 45%, rgb(198 244 50 / 0.12) 74%, transparent)";
const HAZE = "radial-gradient(50% 84% at 50% 106%, rgb(198 244 50 / 0.42), rgb(198 244 50 / 0.17) 45%, rgb(198 244 50 / 0.04) 74%, transparent)";

/**
 * Acid light climbing from under the counter, over whoever is standing there.
 * `pool` fades out on every side, for when no counter hides the edge.
 */
export function SusGlow({ on, pool = false, className }: { on: boolean; pool?: boolean; className?: string }) {
  return (
    <m.div
      aria-hidden
      initial={false}
      animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: "45%" }}
      transition={on ? { duration: 0.5, ease: [0.22, 1, 0.36, 1] } : { duration: 0.2 }}
      className={cn("pointer-events-none absolute inset-0", className)}
    >
      {pool ? (
        <span className="absolute inset-0" style={{ background: POOL }} />
      ) : (
        <>
          <span className={cn(BEAM, "mix-blend-overlay")} style={{ background: TINT }} />
          <span className={BEAM} style={{ background: HAZE }} />
        </>
      )}
    </m.div>
  );
}
