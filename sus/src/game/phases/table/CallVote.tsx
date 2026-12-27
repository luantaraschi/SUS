"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { useGameMutation, useRound } from "@/game/GameProvider";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button, Confirm } from "@/ui";
import { listNames } from "./text";

/**
 * Asking to open the ballot. The table sees who asked and how many are
 * missing. The host does not ask: they open it, after a check, because it ends
 * the talk for everybody.
 *
 * `quiet` is for while somebody is still speaking: one dark button and no
 * line about it. `children` sit next to the button.
 */
export function CallVote({ quiet = false, children }: { quiet?: boolean; children?: ReactNode }) {
  const { round, my, me, isHost, nameOf } = useRound();
  const [toggle, pending] = useGameMutation(api.game.match.toggleCallVote);
  const [checking, setChecking] = useState(false);
  const callers = round.callVote?.byIds ?? [];
  const needed = round.callVote?.needed ?? 0;
  const count = callers.length;

  const before = useRef(count);
  useEffect(() => {
    if (count > before.current) playSfx("callVote");
    before.current = count;
  }, [count]);

  if (!round.callVote) return children ? <div className="flex justify-center">{children}</div> : null;
  const asked = callers.includes(me.id);
  const isGhost = my.city?.isGhost || (round.city !== null && my.hasLeft);
  const canAsk = isGhost ? false : isHost || my.city !== null || my.role === "crew" || my.role === "impostor" || my.role === "juror";
  const others = callers.filter((id) => id !== me.id).map(nameOf);
  const label = isHost ? "Abrir votação" : asked ? "Mudei de ideia" : "Quero votar";
  const slips = <Slips count={count} needed={needed} small={quiet} />;

  return (
    <div className="flex flex-col gap-2 short:gap-0.5">
      {quiet ? null : (
        <div className="flex min-h-6 items-center justify-between gap-3 text-base font-medium">
          <p aria-live="polite" className="min-w-0 leading-tight text-paper [overflow-wrap:anywhere]">
            {count === 0
              ? isGhost
                ? "Os vivos decidem quando votar."
                : isHost
                ? "Quando a mesa quiser, abra a urna."
                : "Já tem certeza? Chame a votação."
              : asked
                ? `${others.length > 0 ? `Você e ${others.length === 1 ? others[0] : `mais ${others.length}`} querem` : "Você quer"} votar.`
                : `${listNames(others)} ${others.length === 1 ? "quer" : "querem"} votar.`}
          </p>
          {slips}
        </div>
      )}
      <div className="flex items-stretch gap-3">
        {canAsk ? (
          <Button
            silent
            pending={pending}
            tone={quiet || (asked && !isHost) ? "dark" : "tomato"}
            aria-pressed={isHost ? undefined : asked}
            onClick={() => {
              buzz(15);
              if (isHost) setChecking(true);
              else void toggle({ seenAt: round.phaseStartedAt });
            }}
            className={cn("min-h-16 min-w-0 flex-1 whitespace-nowrap text-2xl", quiet && "flex-col gap-1.5 px-3 text-xl", my.city && "max-[24rem]:px-2 max-[24rem]:text-xl max-[21rem]:text-lg")}
          >
            {label}
            {quiet ? slips : null}
          </Button>
        ) : quiet ? (
          <p className="flex min-h-16 flex-1 items-center justify-center gap-3 text-base font-medium">Pedidos de votação {slips}</p>
        ) : null}
        {children}
      </div>
      {isHost ? (
        <Confirm
          open={checking}
          onOpenChange={setChecking}
          title="Já dá pra votar?"
          description="A conversa acaba aqui e a urna abre para a mesa inteira."
          confirmLabel="Abrir a urna"
          cancelLabel="Ainda não"
          onConfirm={() => void toggle({ seenAt: round.phaseStartedAt })}
        />
      ) : null}
    </div>
  );
}

/** One paper slip per call, standing up as people ask. */
function Slips({ count, needed, small }: { count: number; needed: number; small: boolean }) {
  return (
    <span role="img" aria-label={`${count} de ${needed} pedidos`} className="flex shrink-0 gap-1">
      {Array.from({ length: needed }, (_, index) => (
        <span key={index} className={cn("rounded-[0.15rem] bg-paper/20", small ? "h-4 w-2.5" : "h-6 w-4")}>
          <span
            className={cn(
              "block h-full rounded-[0.15rem] bg-tungsten transition-[transform,opacity] duration-400 ease-pop",
              index < count ? "-rotate-4" : "translate-y-3 rotate-20 scale-50 opacity-0",
            )}
          />
        </span>
      ))}
    </span>
  );
}
