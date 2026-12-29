"use client";

import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { hubRoomUrl } from "@/lib/hub";
import { useHub } from "@/lib/useHub";
import { useGame } from "./GameProvider";

type HubLinkProps = {
  className?: string;
  /** For a row shared with other buttons: the smallest phones get fewer words. */
  isTight?: boolean;
};

/** Back to the hub room this person came from. Nothing for everybody else. The seat here stays theirs. */
export function HubLink({ className, isTight = false }: HubLinkProps) {
  const hub = useHub(useGame().code);
  if (!hub) return null;
  return (
    <a
      href={hubRoomUrl(hub)}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-full bg-ink/70 pl-3 pr-4 text-base font-semibold leading-tight text-paper transition-colors duration-150 hover:bg-ink",
        isTight && "max-sm:gap-1.5 max-sm:pl-2.5 max-sm:pr-3 max-sm:text-sm max-sm:leading-tight",
        className,
      )}
    >
      <ArrowLeft aria-hidden strokeWidth={2.75} className="size-5 shrink-0" />
      {/* There is a room here too, so the code says which one it is. */}
      <span className="text-balance">
        Voltar <span className={cn(isTight && "max-[22.4rem]:sr-only")}>para a sala</span> {hub}
      </span>
    </a>
  );
}
