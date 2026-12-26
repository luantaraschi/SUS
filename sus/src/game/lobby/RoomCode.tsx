"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import css from "./lobby.module.css";
import type { Invite } from "./useInvite";

const TILTS = [-2.5, 1.5, -1, 2.5];

/** The room code, hung from the flies like the logo. Tap it to copy the link. */
export function RoomCode({ code, invite, className }: { code: string; invite: Invite; className?: string }) {
  const { hidden, copies } = invite;
  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      <div className="relative">
      <button
        type="button"
        onClick={() => void invite.copy()}
        aria-label={hidden ? "Copiar o convite da sala. Código escondido" : `Copiar o convite da sala ${[...code].join(" ")}`}
        className="group relative rounded-felt px-4 transition-transform duration-200 ease-pop active:scale-96"
      >
        {/* Remounts on every copy, so the letters do the wave again. */}
        <span
          key={copies}
          aria-hidden
          className={cn("display flex items-end justify-center gap-[0.04em] text-[length:var(--code)] leading-[0.86]", copies > 0 && css.wave)}
        >
          {[...code].map((letter, index) => (
            <span
              key={index}
              className={css.letter}
              style={{ "--tilt": `${TILTS[index % TILTS.length]}deg`, "--i": index } as React.CSSProperties}
            >
              <span aria-hidden className={css.cord} />
              <span key={String(hidden)} className={cn("block", css.flip)}>
                {hidden ? <span className={css.blank} /> : letter}
              </span>
            </span>
          ))}
        </span>
      </button>
        <button
          type="button"
          aria-pressed={hidden}
          aria-label="Esconder o código de quem assiste à sua tela"
          title={hidden ? "Mostrar o código" : "Esconder o código"}
          onClick={() => invite.setHidden(!hidden)}
          className="absolute bottom-0 left-full grid size-11 place-items-center rounded-full text-sand transition-colors duration-150 hover:text-paper active:scale-90"
        >
          {hidden ? <EyeOff className="size-5" strokeWidth={2.5} /> : <Eye className="size-5" strokeWidth={2.5} />}
        </button>
      </div>
      <Caption key={copies} copied={copies > 0} />
    </div>
  );
}

function Caption({ copied }: { copied: boolean }) {
  const [fresh, setFresh] = useState(copied);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setFresh(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <span aria-live="polite" className={cn(css.hint, fresh ? "font-semibold text-paper" : css.quiet)}>
      {fresh ? "Convite copiado!" : "Toque no código para copiar"}
    </span>
  );
}
