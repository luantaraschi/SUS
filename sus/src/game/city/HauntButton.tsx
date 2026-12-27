"use client";

import { Ghost } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { serverNow, useClockEpoch } from "@/director/clock";
import { cn } from "@/lib/cn";
import { Button } from "@/ui";
import { toast } from "@/ui/toast";
import { useGameMutation, useRound } from "../GameProvider";

/** Whole seconds until `at` on the server clock. */
function useSecondsTo(at: number) {
  const read = () => Math.max(0, Math.ceil((at - serverNow()) / 1000));
  const [left, setLeft] = useState(read);
  const clock = useClockEpoch();
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((at - serverNow()) / 1000)));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [at, clock]);
  return left;
}

/** A ghost asks for a scare. Which one, and when, is up to the theatre, so nobody can be pointed at. */
export function HauntButton({ className }: { className?: string }) {
  const { my } = useRound();
  const [haunt, pending] = useGameMutation(api.game.haunts.haunt);
  const readyAt = my.city?.hauntReadyAt ?? null;
  const left = useSecondsTo(readyAt ?? 0);
  if (readyAt === null) return null;
  return (
    <Button
      tone="paper"
      pending={pending}
      disabled={left > 0}
      icon={<Ghost className="size-6 shrink-0" strokeWidth={2.6} aria-hidden />}
      onClick={() => void haunt({}).then((ok) => ok && toast("Susto encomendado. Já, já alguém pula."))}
      className={cn("min-h-16 whitespace-nowrap px-4 text-2xl tabular-nums", className)}
    >
      {left > 0 ? `Fôlego ${left}s` : "Assombrar"}
    </Button>
  );
}
