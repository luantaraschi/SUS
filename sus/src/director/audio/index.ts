/** The sound booth. Safe to import anywhere: nothing touches Web Audio until unlockAudio(). */
export { duck, playSfx, preload, prepareLine, say, setMusic, unlockAudio } from "./engine";
export { getAudioPrefs, getServerAudioPrefs, setAudioPrefs, subscribeAudioPrefs } from "./prefs";
export type { AudioPrefs } from "./prefs";
export type { LineId, MusicId, SfxId } from "./manifest";
