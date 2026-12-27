"use client";

import * as m from "motion/react-m";
import type { Award, PublicPlayer } from "../../../../convex/game/types";
import type { ModeInfo } from "@/game/modes";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { plural } from "./people";
import { AWARDS, scoreText, type Standing } from "./standings";

/** The programme handed out at the door: tonight's prizes, then the full table. */
export function Playbill({
  awards,
  standings,
  players,
  meId,
  secret,
  isKnockout,
  className,
}: {
  awards: Award[];
  standings: Standing[];
  players: PublicPlayer[];
  meId: string;
  secret: ModeInfo["secret"];
  isKnockout: boolean;
  className?: string;
}) {
  const given = awards.flatMap((award) => {
    const player = players.find((entry) => entry.id === award.playerId);
    return player ? [{ ...award, player }] : [];
  });
  return (
    <article className={cn("paper px-5 pb-6 pt-5 sm:px-7 short:px-4 short:pt-3", className)}>
      {given.length > 0 ? (
        <section aria-labelledby="awards-title">
          <h2 id="awards-title" className="display text-4xl short:text-2xl">
            Prêmios da noite
          </h2>
          <ul className="mt-2">
            {given.map(({ id, player, value }, index) => (
              <m.li
                key={id}
                initial={{ x: -26, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.15 + index * 0.14 }}
                className="flex items-end gap-3 border-b-2 border-dashed border-paper-deep pt-2"
              >
                <span className="w-16 shrink-0 sm:w-20 short:w-12">
                  <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} sizes="80px" />
                </span>
                <p className="min-w-0 flex-1 pb-2">
                  <b className="display block text-[1.7rem] font-black text-tomato-deep sm:text-3xl short:text-xl">{AWARDS[id].title}</b>
                  <span className="block text-base leading-snug sm:text-lg short:text-base">
                    <b className="font-bold">{player.name}</b> {AWARDS[id].fact(value, secret)}
                  </span>
                </p>
              </m.li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="table-title" className={cn(given.length > 0 && "mt-6")}>
        <h2 id="table-title" className="display text-4xl short:text-2xl">
          {isKnockout ? "Quem durou mais" : "Placar final"}
        </h2>
        <ol className="mt-2">
          {standings.map((standing) => {
            const { player, place } = standing;
            return (
              <li key={player.id} className="flex min-h-11 items-center gap-3 text-lg">
                <span className="display w-7 shrink-0 text-center text-2xl tabular-nums">{place}</span>
                <span className={cn("min-w-0 truncate font-semibold", player.id === meId && "bg-tungsten px-1.5")}>
                  {player.name}
                </span>
                {player.wins > 0 ? (
                  <span className="shrink-0 text-base">{plural(player.wins, "vitória", "vitórias")}</span>
                ) : null}
                <span aria-hidden className="h-0 min-w-4 flex-1 border-b-2 border-dotted border-ink/35" />
                <span className={cn("shrink-0", isKnockout ? "text-lg font-semibold" : "display text-3xl tabular-nums")}>{scoreText(standing, isKnockout)}</span>
              </li>
            );
          })}
        </ol>
      </section>
    </article>
  );
}
