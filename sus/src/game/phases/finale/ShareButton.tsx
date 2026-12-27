"use client";

import { useEffect, useState } from "react";
import type { MatchSummary } from "../../../../convex/game/types";
import { Button, Sheet } from "@/ui";
import { toast } from "@/ui/toast";
import { useGame } from "../../GameProvider";
import { modeInfo } from "../../modes";
import { standingsOf } from "./standings";

type Poster = { file: File; url: string; text: string };

/** Paints the poster only when asked. Falls back to download and copy. */
export function ShareButton({ match }: { match: MatchSummary }) {
  const { players, departed, room } = useGame();
  const { secret, isKnockout = false } = modeInfo(room.modeId);
  const [isPainting, setPainting] = useState(false);
  const [isOpen, setOpen] = useState(false);
  const [poster, setPoster] = useState<Poster | null>(null);
  const url = poster?.url;
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);

  const share = async () => {
    if (isPainting) return;
    setPainting(true);
    try {
      const { paintPoster, posterText } = await import("../../share");
      const standings = standingsOf(match, [...players, ...(departed ?? [])]);
      const text = posterText(standings, isKnockout, window.location.origin);
      const file = await paintPoster({
        standings,
        awards: match.awards,
        secret,
        isKnockout,
        host: window.location.host,
      });
      const data = { files: [file], text };
      // On a computer, saving and pasting beats the system dialog.
      if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.(data)) {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          // Closed the share sheet: that is an answer, not a failure.
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      setPoster({ file, text, url: URL.createObjectURL(file) });
      setOpen(true);
    } catch {
      toast("A foto do pódio não saiu. Tenta de novo.", "error");
    } finally {
      setPainting(false);
    }
  };

  const copy = async () => {
    if (!poster) return;
    try {
      await navigator.clipboard.writeText(poster.text);
      toast("Placar copiado");
    } catch {
      toast("O navegador não deixou copiar", "error");
    }
  };

  return (
    <>
      <Button tone="paper" size="sm" pending={isPainting} className="min-h-12 flex-1" onClick={() => void share()}>
        {isPainting ? "Revelando a foto" : "Compartilhar"}
      </Button>
      <Sheet
        open={isOpen}
        onOpenChange={setOpen}
        title="A foto do pódio"
        footer={
          <div className="flex flex-wrap gap-3">
            <a
              href={poster?.url}
              download={poster?.file.name}
              className="felt felt-tomato display inline-flex min-h-13 flex-1 items-center justify-center whitespace-nowrap px-5 text-xl text-ink transition-transform duration-150 active:translate-y-[0.22rem] active:[--lift:0.08rem]"
            >
              Baixar imagem
            </a>
            <Button tone="paper" className="flex-1 whitespace-nowrap" onClick={() => void copy()}>
              Copiar placar
            </Button>
          </div>
        }
      >
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob made on this device
          <img
            src={poster.url}
            alt={`Pódio da partida, com nomes e ${isKnockout ? "vidas" : "pontos"}`}
            width={1080}
            height={1350}
            className="mx-auto h-auto max-h-[56dvh] w-auto max-w-full rounded-paper"
          />
        ) : null}
      </Sheet>
    </>
  );
}
