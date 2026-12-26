"use client";

import { Volume2, VolumeX } from "lucide-react";
import { playSfx, setAudioPrefs } from "@/director/audio";
import { cn } from "@/lib/cn";
import { IconButton } from "@/ui";
import { useAudioPrefs } from "./useAudioPrefs";

const ICON = "col-start-1 row-start-1 size-5 transition-[transform,opacity] duration-250 ease-pop";

/** One tap of silence, for a bus, a class or a sleeping baby. */
export function MuteButton({ className }: { className?: string }) {
  const { muted } = useAudioPrefs();
  return (
    <IconButton
      label={muted ? "Ligar o som" : "Silenciar"}
      className={className}
      onClick={() => {
        setAudioPrefs({ muted: !muted });
        if (muted) playSfx("toggle");
      }}
    >
      <Volume2 aria-hidden strokeWidth={2.6} className={cn(ICON, muted && "scale-50 opacity-0")} />
      <VolumeX aria-hidden strokeWidth={2.6} className={cn(ICON, !muted && "scale-50 opacity-0")} />
    </IconButton>
  );
}
