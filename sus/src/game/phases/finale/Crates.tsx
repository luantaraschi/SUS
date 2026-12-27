"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Actor } from "./Actor";
import { isChampion, seatsOf, type Standing, type Step } from "./standings";

const HEIGHT: Record<number, string> = {
  1: "h-[var(--rise-1)]",
  2: "h-[var(--rise-2)]",
  3: "h-[var(--rise-3)]",
};

const TROPHY: Record<number, string> = {
  1: "bottom-[calc(var(--rise-1)-1.2rem)]",
  2: "bottom-[calc(var(--rise-2)-1.2rem)]",
  3: "bottom-[calc(var(--rise-3)-1.2rem)]",
};

/**
 * Third, second and first come up through the floor on painted crates. `shown`
 * counts how many crates are already up, worst place first.
 */
export function Crates({
  steps,
  shown,
  isOver,
  scoreOf = ({ score }) => `${score} ${score === 1 ? "ponto" : "pontos"}`,
}: {
  steps: Step[];
  shown: number;
  isOver: boolean;
  /** Under the names. Whoever shares a crate shares this too. */
  scoreOf?: (standing: Standing) => ReactNode;
}) {
  // Worst place first: with 1, 2, 3 on stage, the third crate opens the act.
  const turnOf = (place: number) => steps.length - 1 - steps.findIndex((step) => step.place === place);
  const crates = seatsOf(steps);
  return (
    <div
      className={cn(
        "flex h-full w-full items-end justify-center gap-1 overflow-hidden px-2 pt-2 sm:gap-2",
        "[--rise-1:min(44cqh,17rem)] [--rise-2:min(33cqh,12rem)] [--rise-3:max(4.3rem,min(22cqh,8rem))]",
      )}
    >
      {crates.map((crate) => (
        <Crate
          key={`${crate.place}-${crate.standings[0].player.id}`}
          step={crate}
          note={scoreOf(crate.standings[0])}
          isUp={turnOf(crate.place) < shown}
          isCheering={isOver && isChampion(crate, crates)}
        />
      ))}
    </div>
  );
}

function Crate({ step, note, isUp, isCheering }: { step: Step; note: ReactNode; isUp: boolean; isCheering: boolean }) {
  const { place, standings } = step;
  const isFirst = place === 1;
  const size = standings.length;
  const crowd = size > 3;
  return (
    <m.div
      initial={{ y: "115%" }}
      animate={{ y: isUp ? 0 : "115%" }}
      transition={{ type: "spring", stiffness: 210, damping: isFirst ? 17 : 20 }}
      aria-hidden={!isUp}
      style={{ flexGrow: Math.min(size, 4) + (isFirst ? 0.45 : 0), maxWidth: `${crowd ? 46 : size * (isFirst ? 18 : 13)}rem` }}
      className="relative flex min-w-0 basis-0 flex-col items-center justify-end"
    >
      <div className={cn("flex w-full items-end justify-center", crowd && "flex-wrap px-2")}>
        {isUp
          ? standings.map(({ player }) => (
              <m.div
                key={player.id}
                className={cn("-mb-[3%] min-w-0", crowd ? "w-[min(24%,7rem,17cqh)]" : isFirst ? "max-w-[min(17rem,56cqh)] flex-1" : "max-w-[min(13rem,48cqh)] flex-1")}
                animate={isCheering ? { y: [0, "-9%", 0, "-5%", 0] } : { y: 0 }}
                transition={{ duration: 1.1, times: [0, 0.25, 0.5, 0.72, 1], ease: "easeInOut", delay: 0.1 }}
              >
                <Actor player={player} eager pose={isCheering && !crowd ? "flagra" : "base"} sizes="272px" />
              </m.div>
            ))
          : null}
      </div>
      <CrateFront place={place} standings={standings} note={note} crowd={crowd} />
      {isCheering && !crowd ? (
        <m.img
          src="/art/props/trofeu.webp"
          alt=""
          width={512}
          height={512}
          initial={{ y: "-260%", rotate: -50, opacity: 0 }}
          animate={{ y: 0, rotate: 8, opacity: 1 }}
          transition={{ type: "spring", stiffness: 170, damping: 13, delay: 0.25 }}
          className={cn("absolute -right-[7%] w-[clamp(3.6rem,34%,6.5rem)]", TROPHY[place])}
        />
      ) : null}
    </m.div>
  );
}

function CrateFront({ place, standings, note, crowd }: { place: number; standings: Standing[]; note: ReactNode; crowd: boolean }) {
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-t-md text-center",
        "bg-velvet-deep bg-[linear-gradient(rgb(26_15_18/0)_30%,rgb(26_15_18/0.75)),repeating-linear-gradient(90deg,#7a1521_0_3.2rem,#4a0c14_3.2rem_calc(3.2rem+2px))]",
        HEIGHT[place],
      )}
    >
      <span
        aria-hidden
        className="block h-6 w-full bg-[url(/art/stage/bancada.webp)] bg-[length:auto_100%] bg-top bg-repeat-x sm:h-8"
      />
      <span className="sr-only">{place}º lugar: </span>
      <div className="px-1 pt-0.5">
        {crowd ? (
          <p className="text-base font-bold leading-snug">{standings.map(({ player }) => player.name).join(", ")}</p>
        ) : (
          <div className="flex justify-center gap-1">
            {standings.map(({ player }) => (
              <p
                key={player.id}
                className={cn(
                  "min-w-0 flex-1 truncate font-bold leading-tight",
                  place === 1 ? "text-lg text-tungsten sm:text-2xl" : "text-base sm:text-xl",
                )}
              >
                {player.name}
              </p>
            ))}
          </div>
        )}
        <p className="text-base font-medium leading-tight text-sand">{note}</p>
        <p
          aria-hidden
          className={cn(
            // On a low stage the name and the points matter more than the number.
            "display leading-none text-paper/90 [@container(max-height:20rem)]:hidden",
            place === 1 ? "mt-1 text-[clamp(2.4rem,17cqh,6rem)]" : place === 2 ? "text-[clamp(1.5rem,11cqh,4rem)]" : "hidden",
          )}
        >
          {place}
        </p>
      </div>
    </div>
  );
}
