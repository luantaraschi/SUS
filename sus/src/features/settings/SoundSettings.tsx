"use client";

import { playSfx, say, setAudioPrefs, unlockAudio } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Slider, Toggle } from "@/ui";
import { useAudioPrefs } from "./useAudioPrefs";

/**
 * The mixer. Changes are heard at once: the music follows the finger, effects
 * and announcer give a sample when the finger lifts.
 */
export function SoundSettings({ className }: { className?: string }) {
  const { muted, music, sfx, voice } = useAudioPrefs();
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      <Toggle label="Silenciar tudo" checked={muted} onChange={(next) => setAudioPrefs({ muted: next })} />
      <div className="grid gap-x-8 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Slider label="Música" value={music} disabled={muted} onChange={(value) => setAudioPrefs({ music: value })} onCommit={unlockAudio} />
        </div>
        <Slider label="Efeitos" value={sfx} disabled={muted} onChange={(value) => setAudioPrefs({ sfx: value })} onCommit={() => playSfx("applause")} />
        <Slider label="Locutor" value={voice} disabled={muted} onChange={(value) => setAudioPrefs({ voice: value })} onCommit={() => say("welcome")} />
      </div>
    </div>
  );
}
