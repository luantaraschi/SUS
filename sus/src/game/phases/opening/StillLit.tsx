import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { useRound } from "../../GameProvider";
import { Bulbs } from "../../lives/Bulbs";

/**
 * Hangs under the number of the round, in the modes with lives: who is still
 * lit, and with how much light. Up for little more than a second, so the names
 * only come when two are left and they are what the round is about.
 */
export function StillLit() {
  const { round, room, player, nameOf } = useRound();
  const lit = (round.lives ?? []).filter((entry) => entry.left > 0);
  const isFinal = lit.length === 2;
  // Two even rows once a single one gets too tight for a phone.
  const perRow = lit.length > 6 ? Math.ceil(lit.length / 2) : Math.max(4, lit.length);
  const { lives } = room.settings;
  const title = isFinal ? "É a final!" : round.number === 1 ? (lives === 1 ? "Uma vida só" : `${lives} vidas para cada`) : `${lit.length} de pé`;

  return (
    <div className="board -mt-1 w-[min(80vw,29rem)] bg-ink px-3 pb-3 pt-2.5 text-center sm:px-5 short:pb-2 short:pt-1.5">
      <p className={cn("display text-3xl sm:text-4xl short:text-2xl", isFinal && "text-tungsten")}>{title}</p>
      <ul
        style={{ "--row": perRow } as CSSProperties}
        className={cn(
          "mx-auto mt-1.5 flex flex-wrap items-end justify-center gap-y-1.5 short:mt-1",
          isFinal ? "gap-x-6 sm:gap-x-12" : "max-w-[calc(var(--row)*4.5rem)] short:max-w-[calc(var(--row)*3.25rem)]",
        )}
      >
        {lit.map(({ playerId, left }) => {
          const person = player(playerId);
          return (
            <li
              key={playerId}
              className={cn("flex min-w-0 flex-col items-center px-0.5", isFinal ? "w-[40%] max-w-44 short:max-w-24" : "w-[calc(100%/var(--row))]")}
            >
              <span className="block w-full">
                {person ? <Puppet seed={person.avatar.seed} imageUrl={person.avatar.imageUrl} idle={false} sizes={isFinal ? "176px" : "72px"} /> : null}
              </span>
              {isFinal ? <span className="max-w-full truncate text-lg font-bold leading-tight">{nameOf(playerId)}</span> : null}
              <Bulbs left={left} total={lives} className={isFinal ? "mt-1 text-2xl" : lives > 3 ? "text-[0.6rem] sm:text-sm" : "text-xs sm:text-base"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
