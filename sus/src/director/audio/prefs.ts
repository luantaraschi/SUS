/** Volume preferences: one immutable snapshot, kept in localStorage. */

export type AudioPrefs = { muted: boolean; music: number; sfx: number; voice: number };

const KEY = "sus.audio.prefs";
// Written by the previous sound system.
const LEGACY_MUTED = "sus.sound.muted";
const LEGACY_VOLUME = "sus.sound.volume";
const LEGACY_DEFAULT_VOLUME = 0.75;

const DEFAULTS: AudioPrefs = Object.freeze({ muted: false, music: 0.6, sfx: 0.9, voice: 1 });

let snapshot: AudioPrefs | null = null;
const listeners = new Set<() => void>();

function level(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function sanitize(raw: Partial<Record<keyof AudioPrefs, unknown>>, base: AudioPrefs): AudioPrefs {
  return Object.freeze({
    muted: typeof raw.muted === "boolean" ? raw.muted : base.muted,
    music: level(raw.music, base.music),
    sfx: level(raw.sfx, base.sfx),
    voice: level(raw.voice, base.voice),
  });
}

function read(): AudioPrefs {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved === "object") return sanitize(saved, DEFAULTS);
  } catch {
    // Corrupt value or storage blocked: fall through.
  }
  try {
    const muted = window.localStorage.getItem(LEGACY_MUTED) === "true";
    const volume = parseFloat(window.localStorage.getItem(LEGACY_VOLUME) ?? "");
    // The old slider had one volume; at its default the new mix stays at its default.
    const scale = Number.isFinite(volume) ? Math.max(0, volume) / LEGACY_DEFAULT_VOLUME : 1;
    return sanitize(
      { muted, music: DEFAULTS.music * scale, sfx: DEFAULTS.sfx * scale, voice: DEFAULTS.voice * scale },
      DEFAULTS,
    );
  } catch {
    return DEFAULTS;
  }
}

export function getAudioPrefs(): AudioPrefs {
  if (typeof window === "undefined") return DEFAULTS;
  return (snapshot ??= read());
}

/** Third argument of useSyncExternalStore: what the server rendered. */
export function getServerAudioPrefs(): AudioPrefs {
  return DEFAULTS;
}

export function setAudioPrefs(patch: Partial<AudioPrefs>): void {
  if (typeof window === "undefined") return;
  snapshot = sanitize(patch, getAudioPrefs());
  try {
    window.localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Private mode or full storage: the choice still holds for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeAudioPrefs(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
