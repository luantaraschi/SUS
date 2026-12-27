import {
  GROUPS, LINE_GAIN, MUSIC, SFX, lineUrl, musicUrl, sfxUrls,
  type LineId, type MusicId, type PreloadGroup, type SfxId,
} from "./manifest";
import { getAudioPrefs, subscribeAudioPrefs } from "./prefs";

const MAX_VOICES = 16;
const MAX_VOICES_PER_ID = 4;
/** A sound that arrives this late (slow download) would land on the wrong moment. */
const SFX_STALE_S = 0.5;
const LINE_STALE_S = 1.5;
const MUSIC_FADE_S = 1.2;
const MUSIC_UNDER_VOICE = 0.3;
/** Decoded music weighs 10 to 20 MB a track, so only the latest ones stay in memory. */
const MUSIC_KEPT = 3;
const SEQUENCE_RESET_S = 12;
/** Events that count as a user gesture for autoplay. A touch pointerdown does not. */
const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;

type Clip = { buffer: AudioBuffer; lead: number };
type Voice = { id: SfxId; source: AudioBufferSourceNode; gain: GainNode };
type Track = { id: MusicId; source: AudioBufferSourceNode; gain: GainNode };
type Desk = {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  /** Sits under the music bus: announcer and dramatic silence. */
  musicDuck: GainNode;
  sfx: GainNode;
  voice: GainNode;
};

let desk: Desk | null = null;
const clips = new Map<string, Promise<Clip | null>>();
const pendingGroups = new Set<PreloadGroup>();

let voices: Voice[] = [];
const lastTake = new Map<SfxId, { index: number; at: number }>();

let wantedMusic: MusicId | null = null;
let track: Track | null = null;
let musicRecency: MusicId[] = [];

let line: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let lineTicket = 0;
let silentUntil = 0;

/** Sound must never break the game: whatever goes wrong here stays here. */
function quietly(action: () => void): void {
  try {
    action();
  } catch {
    // Ignored on purpose.
  }
}

const isHidden = () => document.visibilityState === "hidden";

/** The desk, only while it can actually be heard. */
function liveDesk(): Desk | null {
  return desk && desk.ctx.state === "running" && !isHidden() && !getAudioPrefs().muted ? desk : null;
}

function ramp({ ctx }: Desk, param: AudioParam, to: number, seconds: number): void {
  const now = ctx.currentTime;
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(to, now + seconds);
}

function fadeOutAndStop(d: Desk, node: { source: AudioBufferSourceNode; gain: GainNode }, seconds: number): void {
  quietly(() => {
    ramp(d, node.gain.gain, 0, seconds);
    node.source.stop(d.ctx.currentTime + seconds);
  });
}

// --- Desk ------------------------------------------------------------------

function buildDesk(): Desk | null {
  const Context =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const bus = (into: AudioNode, value = 1) => {
    const gain = ctx.createGain();
    gain.gain.value = value;
    gain.connect(into);
    return gain;
  };
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  limiter.connect(ctx.destination);
  const master = bus(limiter, 0);
  const music = bus(master, 0);
  return { ctx, master, music, musicDuck: bus(music), sfx: bus(master, 0), voice: bus(master, 0) };
}

function applyPrefs(): void {
  if (!desk) return;
  const prefs = getAudioPrefs();
  // The compressor adds about 2 dB of make-up gain; the master takes it back.
  ramp(desk, desk.master.gain, prefs.muted ? 0 : 0.8, 0.05);
  ramp(desk, desk.music.gain, prefs.music, 0.05);
  ramp(desk, desk.sfx.gain, prefs.sfx, 0.05);
  ramp(desk, desk.voice.gain, prefs.voice, 0.05);
  if (prefs.muted) {
    stopLine();
    // Otherwise unmuting later would let the track of an old phase through.
    if (track) fadeOutAndStop(desk, track, 0.05);
    track = null;
  }
  catchUp();
}

/** Starts whatever was asked for while sound was locked, hidden or muted. */
function catchUp(): void {
  if (!liveDesk()) return;
  pendingGroups.forEach(loadGroup);
  pendingGroups.clear();
  void syncMusic(MUSIC_FADE_S);
}

function resume(): void {
  quietly(() => {
    if (!desk || isHidden()) return;
    if (desk.ctx.state !== "running") void desk.ctx.resume().catch(() => {});
  });
}

function onStateChange(): void {
  quietly(() => {
    if (!desk) return;
    const running = desk.ctx.state === "running";
    // Locked by autoplay rules or interrupted by a call: the next gesture resumes it.
    GESTURES.forEach((name) =>
      running ? window.removeEventListener(name, resume) : window.addEventListener(name, resume),
    );
    if (running) catchUp();
  });
}

function onVisibilityChange(): void {
  quietly(() => {
    if (!desk) return;
    if (!isHidden()) return resume();
    // Half a sentence or half an applause makes no sense when the player returns.
    stopLine();
    voices.forEach((voice) => voice.source.stop());
    void desk.ctx.suspend().catch(() => {});
  });
}

export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  quietly(() => {
    if (!desk) {
      desk = buildDesk();
      if (!desk) return;
      desk.ctx.addEventListener("statechange", onStateChange);
      document.addEventListener("visibilitychange", onVisibilityChange);
      subscribeAudioPrefs(() => quietly(applyPrefs));
      applyPrefs();
      onStateChange();
    }
    resume();
  });
}

// --- Loading ---------------------------------------------------------------

/** Seconds of digital silence before the attack: MP3 padding that some decoders keep. */
function leadIn(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const limit = Math.min(data.length, Math.round(buffer.sampleRate * 0.08));
  for (let i = 0; i < limit; i++) if (Math.abs(data[i]) > 0.003) return i / buffer.sampleRate;
  return 0;
}

function load(url: string): Promise<Clip | null> {
  const cached = clips.get(url);
  if (cached) return cached;
  const { ctx } = desk!;
  const clip = (async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      return { buffer, lead: leadIn(buffer) };
    } catch {
      clips.delete(url); // a later request may find the network back
      return null;
    }
  })();
  clips.set(url, clip);
  return clip;
}

function loadGroup(group: PreloadGroup): void {
  const { sfx, music, lines } = GROUPS[group];
  const prefs = getAudioPrefs();
  if (prefs.sfx > 0) sfx.flatMap(sfxUrls).forEach(load);
  if (prefs.voice > 0) lines.map(lineUrl).forEach(load);
  if (prefs.music > 0) music.forEach((id) => void loadMusic(id));
}

function loadMusic(id: MusicId): Promise<Clip | null> {
  musicRecency = [id, ...musicRecency.filter((other) => other !== id)];
  musicRecency
    .slice(MUSIC_KEPT)
    .filter((other) => other !== track?.id)
    .forEach((other) => clips.delete(musicUrl(other)));
  return load(musicUrl(id));
}

export function preload(group: PreloadGroup): void {
  if (typeof window === "undefined") return;
  pendingGroups.add(group);
  quietly(catchUp);
}

// --- Effects ---------------------------------------------------------------

function pickTake(id: SfxId, now: number): number {
  const { takes, sequence } = SFX[id];
  const last = lastTake.get(id);
  let index = 0;
  if (sequence) {
    index = last && now - last.at < SEQUENCE_RESET_S ? (last.index + 1) % takes : 0;
  } else if (takes > 1) {
    // Any take but the one just heard.
    index = last
      ? (last.index + 1 + Math.floor(Math.random() * (takes - 1))) % takes
      : Math.floor(Math.random() * takes);
  }
  lastTake.set(id, { index, at: now });
  return index;
}

function makeRoom(d: Desk, id: SfxId): void {
  const same = voices.filter((voice) => voice.id === id);
  const oldest = same.length >= MAX_VOICES_PER_ID ? same[0] : voices.length >= MAX_VOICES ? voices[0] : null;
  if (!oldest) return;
  voices = voices.filter((voice) => voice !== oldest);
  fadeOutAndStop(d, oldest, 0.03);
}

export function playSfx(id: SfxId, opts: { gain?: number; rate?: number; delay?: number } = {}): void {
  if (typeof window === "undefined") return;
  quietly(() => {
    const d = liveDesk();
    if (!d || getAudioPrefs().sfx === 0) return;
    const spec = SFX[id];
    const { ctx } = d;
    const due = ctx.currentTime + Math.max(0, opts.delay ?? 0);
    const url = sfxUrls(id)[pickTake(id, due)];
    void load(url).then((clip) =>
      quietly(() => {
        if (!clip || liveDesk() !== d || ctx.currentTime - due > SFX_STALE_S) return;
        makeRoom(d, id);
        const source = ctx.createBufferSource();
        source.buffer = clip.buffer;
        source.playbackRate.value = (opts.rate ?? 1) * (spec.fixed ? 1 : 0.95 + Math.random() * 0.1);
        const gain = ctx.createGain();
        gain.gain.value = spec.gain * (opts.gain ?? 1);
        source.connect(gain).connect(d.sfx);
        const voice: Voice = { id, source, gain };
        voices.push(voice);
        source.onended = () => {
          voices = voices.filter((other) => other !== voice);
          gain.disconnect();
        };
        source.start(Math.max(due, ctx.currentTime), clip.lead);
      }),
    );
  });
}

// --- Music -----------------------------------------------------------------

const audibleMusic = () => (getAudioPrefs().music > 0 ? wantedMusic : null);

async function syncMusic(fade: number): Promise<void> {
  const d = desk;
  if (!d) return;
  const target = audibleMusic();
  if (track?.id === target || (!track && !target)) return;
  const clip = target ? await loadMusic(target) : null;
  quietly(() => {
    // The wish may have changed, or another call may have served it, while loading.
    if (target !== audibleMusic() || track?.id === target || (target && !liveDesk())) return;
    if (track) fadeOutAndStop(d, track, fade);
    track = null;
    if (!target || !clip) return;
    const spec = MUSIC[target];
    const source = d.ctx.createBufferSource();
    source.buffer = clip.buffer;
    source.loop = true;
    source.loopStart = spec.loopStart;
    source.loopEnd = spec.loopStart + spec.loopLength;
    const gain = d.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(d.musicDuck);
    source.onended = () => gain.disconnect();
    ramp(d, gain.gain, spec.gain, fade);
    source.start(0, spec.loopStart + spec.entry);
    track = { id: target, source, gain };
  });
}

export function setMusic(id: MusicId | null, opts: { fade?: number } = {}): void {
  if (typeof window === "undefined") return;
  wantedMusic = id;
  // Fading out works in any state; starting needs a live desk.
  if (id === null || liveDesk()) void syncMusic(Math.max(0.02, opts.fade ?? MUSIC_FADE_S));
}

// --- Announcer and ducking -------------------------------------------------

function applyDuck(seconds: number): void {
  if (!desk) return;
  const level = Date.now() < silentUntil ? 0 : line ? MUSIC_UNDER_VOICE : 1;
  ramp(desk, desk.musicDuck.gain, level, seconds);
}

function stopLine(): void {
  lineTicket++;
  if (!line || !desk) return;
  fadeOutAndStop(desk, line, 0.08);
  line = null;
  applyDuck(0.4);
}

/** Fetches a line that belongs to one round only, ahead of the moment it is said. */
export function prepareLine(id: LineId): void {
  if (typeof window === "undefined") return;
  quietly(() => {
    if (liveDesk() && getAudioPrefs().voice > 0) void load(lineUrl(id));
  });
}

export function say(id: LineId): void {
  if (typeof window === "undefined") return;
  quietly(() => {
    const d = liveDesk();
    if (!d || getAudioPrefs().voice === 0) return;
    stopLine();
    const ticket = lineTicket;
    const asked = d.ctx.currentTime;
    void load(lineUrl(id)).then((clip) =>
      quietly(() => {
        if (!clip || ticket !== lineTicket || liveDesk() !== d) return;
        if (d.ctx.currentTime - asked > LINE_STALE_S) return;
        const source = d.ctx.createBufferSource();
        source.buffer = clip.buffer;
        const gain = d.ctx.createGain();
        gain.gain.value = LINE_GAIN;
        source.connect(gain).connect(d.voice);
        const current = { source, gain };
        source.onended = () =>
          quietly(() => {
            gain.disconnect();
            if (line !== current) return;
            line = null;
            applyDuck(0.7);
          });
        line = current;
        applyDuck(0.12);
        source.start(0, clip.lead);
      }),
    );
  });
}

export function duck(ms: number): void {
  if (typeof window === "undefined" || !(ms > 0)) return;
  quietly(() => {
    silentUntil = Math.max(silentUntil, Date.now() + ms);
    applyDuck(0.08);
    setTimeout(() => quietly(() => applyDuck(0.6)), ms + 1);
  });
}
