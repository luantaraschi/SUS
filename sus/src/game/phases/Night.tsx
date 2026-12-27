"use client";

import { useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { PlayerId } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { HauntButton } from "../city/HauntButton";
import { House, HOUSE_RATIO } from "../city/House";
import { RoleChip } from "../city/RoleChip";
import { NightSky } from "../city/Sky";
import { useTown } from "../city/town";
import { useGameMutation, useRound } from "../GameProvider";
import { PeekSecret } from "./opening/PeekSecret";
import { chunkRows } from "./table/seats";

/**
 * Everybody taps a house, whatever they are. Nothing on this screen depends on
 * the role: same light, words, touches and sound. What a role adds is on the
 * card, and only while a finger holds it up.
 */
export function Night() {
  const { round, my, me, player } = useRound();
  const city = round.city!;
  const { target, choose } = usePick();
  const isAwake = round.gate.eligibleIds.includes(me.id) && my.city !== null && !my.city.isGhost;
  const fallenOf = (id: PlayerId) => city.fallen.find((entry) => entry.playerId === id);
  const owners = round.participantIds.flatMap((id) => player(id) ?? []);
  const { rows, seat, isShort } = useTown(owners.length);
  const { beyond } = city;

  return (
    <div className="relative isolate flex h-full flex-col short:flex-row">
      <NightSky />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-2 short:min-w-0 short:basis-[62%]">
        {chunkRows(owners, rows).map((row, at) => (
          <ul key={at} className="flex justify-center">
            {row.map((owner) => {
              const fallen = fallenOf(owner.id);
              const callers = beyond?.picks.filter((pick) => pick.targetId === owner.id) ?? [];
              const role = beyond?.roles.find((entry) => entry.playerId === owner.id)?.role;
              const { isFan, face, step } = layCallers(Math.min(callers.length, MOST_CALLERS), seat);
              return (
                <House
                  key={owner.id}
                  player={owner}
                  index={round.participantIds.indexOf(owner.id)}
                  isMe={owner.id === me.id}
                  fallen={fallen}
                  isPicked={isAwake && target === owner.id}
                  label={`Marcar a casa de ${owner.id === me.id ? "você" : owner.name}`}
                  onPick={isAwake && !fallen ? () => choose(owner.id) : undefined}
                  badge={role ? <RoleChip role={role} isTight={seat < 96} /> : null}
                  callers={
                    callers.length > 0 ? (
                      <span className={cn("absolute -right-1 z-1 flex", isFan ? (seat < 96 ? "top-[calc(2%+1.05rem)]" : "top-[calc(2%+1.4rem)]") : "top-[18%] flex-col")}>
                        {callers.slice(0, MOST_CALLERS).map(({ voterId }, at) => {
                          const voter = player(voterId);
                          const isKiller = beyond?.roles.find((entry) => entry.playerId === voterId)?.role === "impostor";
                          return voter ? (
                            <span key={voterId} style={{ width: face, height: face, ...(at > 0 ? { [isFan ? "marginLeft" : "marginTop"]: step } : {}) }} className={cn("block shrink-0 overflow-hidden rounded-full shadow-[0_0.1rem_0.3rem_rgb(10_4_6/0.6)]", isKiller ? "bg-tomato" : "bg-paper")}>
                              <Puppet seed={voter.avatar.seed} imageUrl={voter.avatar.imageUrl} idle={false} sizes="36px" />
                              <span className="sr-only">{voter.name} marcou esta casa</span>
                            </span>
                          ) : null;
                        })}
                      </span>
                    ) : null
                  }
                  seat={seat}
                />
              );
            })}
          </ul>
        ))}
      </div>
      <Strip target={isAwake ? target : null} isAwake={isAwake} isBeside={isShort} />
    </div>
  );
}

const MOST_CALLERS = 4;

/**
 * The faces on a door, in px, between the role and the name. A column down the
 * side of a big house. A small one has no height for it: they fan out across.
 */
function layCallers(count: number, seat: number) {
  const isFan = seat < 120;
  const face = isFan ? 24 : seat < 170 ? 28 : 36;
  const wall = (seat * 0.92) / HOUSE_RATIO;
  const space = isFan ? seat : wall * 0.79 - 28;
  return { isFan, face, step: count > 1 ? Math.min(2, (space - face) / (count - 1) - face) : 2 };
}

/** Tapping again before the server answered only changes what is sent next. */
function usePick() {
  const { my, round } = useRound();
  const [pick] = useGameMutation(api.game.match.pick);
  const [wanted, setWanted] = useState<PlayerId | null>(null);
  const latest = useRef<PlayerId | null>(null);
  const isSending = useRef(false);

  async function choose(id: PlayerId) {
    playSfx("tap", { gain: 0.5 });
    latest.current = id;
    setWanted(id);
    if (isSending.current) return;
    isSending.current = true;
    let sent: PlayerId | null = null;
    while (latest.current && latest.current !== sent) {
      sent = latest.current;
      if (!(await pick({ targetId: sent, seenAt: round.phaseStartedAt }))) {
        latest.current = null;
        setWanted(null);
      }
    }
    isSending.current = false;
  }

  const target = wanted ?? my.city?.pickId ?? null;
  // Somebody may leave the room with my mark still on their door.
  return { target: target && round.gate.eligibleIds.includes(target) ? target : null, choose };
}

function Strip({ target, isAwake, isBeside }: { target: PlayerId | null; isAwake: boolean; isBeside: boolean }) {
  const { round, my, me, nameOf } = useRound();
  const { eligibleIds, doneCount } = round.gate;
  const isGhost = my.city?.isGhost ?? false;
  const everyone = doneCount >= eligibleIds.length;
  const count = `${doneCount} de ${eligibleIds.length} já marcaram.`;
  const words = !isAwake
    ? isGhost
      ? { title: "Você vê tudo", detail: "Cada carinha está na porta que marcou." }
      : { title: "Só as luzes", detail: `Da plateia não dá para ver quem é quem. ${count}` }
    : target
      ? { title: target === me.id ? "Marcou a sua casa" : `Marcou ${nameOf(target)}`, detail: everyone ? "Todo mundo marcou. Já vai amanhecer." : `Dá para trocar. ${count}` }
      : { title: "Toque numa casa", detail: "Esqueceu para que serve? Segure o envelope." };
  return (
    <div
      className={cn(
        "relative z-1 mx-auto flex w-full max-w-2xl shrink-0 items-center gap-3 px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-2",
        isBeside && "mx-0 w-[38%] flex-col items-stretch justify-center px-3 py-0",
      )}
    >
      <div aria-live="polite" className="min-w-0 flex-1 short:flex-none">
        <p className="display display-shadow text-[1.9rem] wrap-anywhere line-clamp-2 sm:text-5xl short:text-3xl">{words.title}</p>
        <p className="mt-0.5 min-h-10 text-base leading-tight text-sand sm:text-lg">{words.detail}</p>
      </div>
      {isGhost ? <HauntButton /> : <PeekSecret className="short:self-start" />}
    </div>
  );
}
