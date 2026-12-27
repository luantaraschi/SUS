"use client";

import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import css from "./lobby.module.css";

/** The whole match on one paper ticket. Phones only: the desk is on tap. */
export function Ticket({
  packTitle,
  packSize,
  lines,
  canEdit,
  hasPack = true,
  onOpenPack,
  onOpenDesk,
  className,
}: {
  packTitle: string | null;
  /** Already in words: "120 pares". */
  packSize: string | null;
  lines: [string, string];
  canEdit: boolean;
  /** False when there is none to change, and that half only informs. */
  hasPack?: boolean;
  onOpenPack: () => void;
  onOpenDesk: () => void;
  className?: string;
}) {
  const half = "flex min-h-12 min-w-0 flex-col justify-center px-4 max-[24rem]:px-3 py-1 [@media(min-height:50rem)]:py-1.5 text-left transition-[background-color] duration-150 active:bg-ink/10";
  const pack = (
    <>
      <span key={packTitle} className={cn("display truncate text-xl", css.caption)}>
        {packTitle ?? " "}
      </span>
      <span className="truncate text-base leading-tight text-ink/75">{packSize ?? "\u00a0"}</span>
    </>
  );
  return (
    <div className={cn("paper mx-auto grid w-full max-w-md -rotate-[0.6deg] grid-cols-[2fr_3fr] min-[24rem]:grid-cols-[3fr_4fr] overflow-hidden", className)}>
      {canEdit && hasPack ? (
        <button type="button" onClick={onOpenPack} className={half} aria-label={`Trocar o pacote. Agora: ${packTitle ?? "carregando"}`}>
          {pack}
        </button>
      ) : (
        <div className={half}>{pack}</div>
      )}
      <button
        type="button"
        onClick={onOpenDesk}
        aria-label={`${canEdit ? "Mudar os ajustes" : "Ver os ajustes"}. ${lines.join(", ")}`}
        className={cn(half, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-l-2 border-dashed border-ink/25")}
      >
        <span className="min-w-0">
          <span key={lines[0]} className={cn("display block truncate text-xl", css.caption)}>
            {lines[0]}
          </span>
          <span key={lines[1]} className={cn("block truncate text-base leading-tight text-ink/75", css.caption)}>
            {lines[1]}
          </span>
        </span>
        <SlidersHorizontal aria-hidden className="size-5 shrink-0 text-ink/70" strokeWidth={2.75} />
      </button>
    </div>
  );
}
