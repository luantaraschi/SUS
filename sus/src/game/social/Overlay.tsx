"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { reactionOf, throwOf, type ReactionId, type ThrowId } from "./catalog";
import { ReactionArt, SplatArt, ThrowArt } from "./FeltIcon";
import { follow, puppetOf, type Placement } from "./follow";
import { FLIGHT_MS, sound, useActs, type Act } from "./live";
import css from "./social.module.css";

type Names = (id: Act["targetId"]) => string;

const POP = { type: "spring", stiffness: 520, damping: 24, mass: 0.7 } as const;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Everything people do, drawn over the puppets. Never catches a tap. */
export function Overlay({ typingIds, meId, nameOf }: { typingIds: readonly string[]; meId: string; nameOf: Names }) {
  const acts = useActs();
  const speaking = new Set(acts.filter((act) => act.kind === "text").map((act) => act.playerId as string));
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-4 overflow-hidden">
      <AnimatePresence>
        {acts.map((act) =>
          act.kind === "text" ? (
            <Bubble key={act.key} playerId={act.playerId} name={nameOf(act.playerId)} mine={act.mine} ghostly={act.isGhostly}>
              {act.text}
            </Bubble>
          ) : act.kind === "emoji" ? (
            <Placard key={act.key} playerId={act.playerId} name={nameOf(act.playerId)} id={reactionOf(act.text)!.id} />
          ) : (
            <Throw key={act.key} act={act} atMe={act.targetId === meId} />
          ),
        )}
        {typingIds
          .filter((id) => !speaking.has(id))
          .map((id) => (
            <Bubble key={`typing-${id}`} playerId={id} name={nameOf(id as Act["playerId"])} mine={id === meId} quiet>
              <span className="flex h-5 items-center gap-1.5">
                {[0, 1, 2].map((dot) => (
                  <span key={dot} className={cn("size-2 rounded-full bg-ink", css.dot)} />
                ))}
              </span>
            </Bubble>
          ))}
      </AnimatePresence>
    </div>
  );
}

/** A box pinned to a player. The wrapper travels, the child springs. */
function Pinned({ playerId, placement, quiet, className, children }: { playerId: string; placement: Placement; quiet?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? follow(ref.current, playerId, placement, quiet) : undefined), [playerId, placement, quiet]);
  return (
    <div ref={ref} className={cn("group invisible absolute left-0 top-0", className)}>
      {children}
    </div>
  );
}

function Bubble({ playerId, name, mine, ghostly, quiet, children }: { playerId: string; name: string; mine: boolean; ghostly?: boolean; quiet?: boolean; children: ReactNode }) {
  const paint = ghostly ? "bg-[#cfe0e6]" : mine ? "bg-tungsten" : "bg-paper";
  return (
    <Pinned playerId={playerId} placement="bubble" quiet={quiet} className="w-max max-w-[min(20rem,86vw)]">
      <m.div
        initial={{ scale: 0.3, y: 14, rotate: -7 }}
        animate={{ scale: 1, y: 0, rotate: -1 }}
        exit={{ scale: 0.7, y: 6, opacity: 0, transition: { duration: 0.16 } }}
        transition={POP}
        style={{ transformOrigin: "var(--tail, 80%) 100%" }}
        className={cn("relative text-ink", ghostly && "opacity-85")}
      >
        {/* When it climbs over a neighbour, a cord still ties it to its owner. */}
        <span
          className={cn("absolute left-0 h-px w-[3px] origin-top group-data-[spot=wings]:hidden group-data-[side=above]:top-full group-data-[side=below]:bottom-full group-data-[side=below]:origin-bottom", paint)}
          style={{ transform: "translateX(calc(var(--tail) - 1.5px)) scaleY(calc(var(--cord, 0) + 6))" }}
        />
        <span
          className={cn("absolute left-0 size-4 rounded-[0.2rem] group-data-[spot=wings]:hidden group-data-[side=above]:-bottom-1.5 group-data-[side=below]:-top-1.5", paint)}
          style={{ transform: "translateX(calc(var(--tail) - 0.5rem)) rotate(45deg)" }}
        />
        <div className={cn("relative rounded-[1rem] px-3.5 py-2 shadow-[0_0.5rem_1.2rem_rgb(10_4_6/0.45)]", paint)}>
          <p className="hidden text-sm font-semibold leading-tight opacity-70 group-data-[spot=wings]:block">{name}</p>
          <div className="text-base font-semibold leading-tight wrap-anywhere">{children}</div>
        </div>
      </m.div>
    </Pinned>
  );
}

function Placard({ playerId, name, id }: { playerId: string; name: string; id: ReactionId }) {
  return (
    <Pinned playerId={playerId} placement="placard" className="size-14">
      <m.div
        initial={{ y: "95%", scale: 0.4, rotate: 26 }}
        animate={{ y: 0, scale: 1, rotate: 0 }}
        exit={{ y: "80%", scale: 0.5, opacity: 0, transition: { duration: 0.2, ease: "easeIn" } }}
        transition={{ type: "spring", stiffness: 460, damping: 17, mass: 0.8 }}
        className="relative size-full"
      >
        <div className={cn("size-full", css.held)}>
          <span className="absolute left-1/2 top-[70%] h-[85%] w-[7%] min-w-1 -translate-x-1/2 rounded-b-full bg-[linear-gradient(90deg,#c98f4e,#8a5a2a)]" />
          <ReactionArt id={id} className={cn("relative size-full", id === "clap" && css.clapping, id === "laugh" && css.laughing)} />
        </div>
        {/* Off stage there is no puppet to say whose it is. */}
        <span className="absolute right-0 top-[88%] hidden max-w-32 truncate rounded-[0.25rem] bg-paper px-2 py-0.5 text-sm font-bold leading-tight text-ink group-data-[spot=wings]:block">{name}</span>
      </m.div>
    </Pinned>
  );
}

/* ------------------------------------------------------------------ */

type Point = { x: number; y: number };

/** A thrown thing: straight in x, gravity in y, always spinning. */
function arc(from: Point, to: Point, options: { height: number; spin: number; scale: number }): Keyframe[] {
  const steps = 18;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t - options.height * 4 * t * (1 - t);
    const scale = options.scale + (1 - options.scale) * t;
    return { transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${options.spin * t}deg) scale(${scale})`, offset: t };
  });
}

const RECOIL: Record<ThrowId, (side: number) => Keyframe[]> = {
  tomato: (side) => [
    { transform: "none" },
    { transform: `translate3d(${side * 7}%, 2%, 0) rotate(${side * 12}deg) scale(1.05, 0.9)`, offset: 0.16 },
    { transform: `translate3d(${side * -2.5}%, 0, 0) rotate(${side * -5}deg) scale(0.98, 1.04)`, offset: 0.5 },
    { transform: `rotate(${side * 2}deg)`, offset: 0.76 },
    { transform: "none" },
  ],
  egg: (side) => RECOIL.tomato(side),
  flower: () => [
    { transform: "none" },
    { transform: "scale(1.04, 0.93)", offset: 0.2 },
    { transform: "translate3d(0, -7%, 0) scale(0.98, 1.04)", offset: 0.5 },
    { transform: "none" },
  ],
  applause: () => [
    { transform: "none" },
    { transform: "translate3d(0, -9%, 0) scale(0.97, 1.05)", offset: 0.25 },
    { transform: "scale(1.04, 0.95)", offset: 0.5 },
    { transform: "translate3d(0, -5%, 0)", offset: 0.75 },
    { transform: "none" },
  ],
  mock: (side) => [
    { transform: "none" },
    { transform: `rotate(${side * 6}deg) scale(1, 0.95)`, offset: 0.2 },
    { transform: `rotate(${side * -5}deg) scale(1, 0.95)`, offset: 0.45 },
    { transform: `rotate(${side * 3}deg)`, offset: 0.7 },
    { transform: "none" },
  ],
};

const SPLATS: Partial<Record<ThrowId, string[]>> = {
  tomato: ["#f0442e", "#c92f1d", "#ff7a5e", "#fff0d6"],
  egg: ["#fff6e6", "#ffb732", "#ffd98a"],
};

function Throw({ act, atMe }: { act: Act; atMe: boolean }) {
  const item = throwOf(act.text)!;
  const id = item.id;
  const flying = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const targetId = act.targetId!;

  useEffect(() => {
    const el = flying.current;
    const target = puppetOf(targetId);
    // Aimed at somebody who is not on this screen: the history tells it.
    if (!el || !target) return;
    const box = target.getBoundingClientRect();
    const splats = SPLATS[id];
    const to = { x: box.left + box.width / 2, y: box.top + box.height * (splats ? 0.52 : 0.02) };
    const thrower = act.mine ? null : puppetOf(act.playerId)?.getBoundingClientRect();
    // Mine leaves my hand, big and close to the lens. Others throw from the ledge.
    const from = thrower
      ? { x: thrower.left + thrower.width / 2, y: thrower.top + thrower.height * 0.3 }
      : { x: window.innerWidth / 2, y: window.innerHeight + 60 };
    const side = to.x >= from.x ? 1 : -1;

    const land = () => {
      setLanded(true);
      const y = box.top + box.height * 0.5;
      if (splats) stage.burst("fluff", { x: to.x, y, amount: 24, colors: splats });
      if (id === "applause") stage.burst("confetti", { x: to.x, y: box.top, amount: 26 });
      sound(item.cue);
      if (atMe) {
        buzz(id === "tomato" || id === "egg" ? [35, 40, 20] : 20);
        if (splats) stage.shake();
      }
      if (!calm()) target.animate(RECOIL[id](side), { duration: 520, easing: "ease-out" });
    };

    if (calm()) {
      land();
      return;
    }
    const size = Math.max(44, box.width * 0.5);
    el.style.width = el.style.height = `${size}px`;
    const height = Math.min(from.y, to.y) - Math.max(24, Math.min(from.y, to.y) - Math.max(130, Math.abs(to.x - from.x) * 0.32));
    const flight = el.animate(arc(from, to, { height, spin: side * (splats ? 560 : 360), scale: thrower ? 0.7 : 2.6 }), {
      duration: FLIGHT_MS,
      easing: "cubic-bezier(0.3, 0.1, 0.75, 1)",
      fill: "both",
    });
    flight.onfinish = land;
    return () => {
      flight.onfinish = null;
      flight.cancel();
    };
  }, [act, atMe, id, item, targetId]);

  if (!landed) {
    return (
      <div ref={flying} className="absolute left-0 top-0 size-0 will-change-transform">
        <ThrowArt id={id} className="size-full drop-shadow-[0_0.5rem_0.5rem_rgb(10_4_6/0.5)]" />
      </div>
    );
  }
  const splat = id === "tomato" || id === "egg";
  return (
    <Pinned playerId={targetId} placement={splat ? "face" : "crown"} className="data-[spot=wings]:hidden">
      {splat ? (
        <div className={cn("size-full", css.drip)}>
          <SplatArt id={id} className="size-full drop-shadow-[0_0.2rem_0.25rem_rgb(10_4_6/0.45)]" />
        </div>
      ) : (
        <div className={cn("size-full", id === "flower" ? css.perch : css.linger)}>
          <ThrowArt id={id} className={cn("size-full", id === "applause" && css.clapping, id === "mock" && css.laughing)} />
        </div>
      )}
    </Pinned>
  );
}
