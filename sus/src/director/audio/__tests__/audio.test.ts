import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MUSIC, SFX, lineUrl, musicUrl, sfxUrls, GROUPS, type LineId, type MusicId, type SfxId } from "../manifest";
import { FakeContext, installBrowser, settle } from "./fakes";

type Booth = typeof import("../index");

/** A fresh module graph is what a page reload looks like. */
async function loadPage(): Promise<Booth> {
  vi.resetModules();
  return import("../index");
}

let browser: ReturnType<typeof installBrowser>;
let booth: Booth;

beforeEach(async () => {
  browser = installBrowser();
  booth = await loadPage();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function unlocked() {
  booth.unlockAudio();
  await settle();
  return browser.ctx();
}

/** The gains between a source and the speakers, source side first. */
function chain(source: { outputs: unknown[] }): number[] {
  const values: number[] = [];
  let node = source.outputs[0] as { gain?: { value: number }; outputs?: unknown[] } | undefined;
  while (node) {
    if (node.gain) values.push(node.gain.value);
    node = node.outputs?.[0] as typeof node;
  }
  return values;
}

describe("preferences", () => {
  it("keeps the saved volume after a reload, all the way to the speakers", async () => {
    booth.setAudioPrefs({ sfx: 0.25, music: 0.4 });

    const reloaded = await loadPage();
    expect(reloaded.getAudioPrefs()).toEqual({ muted: false, music: 0.4, sfx: 0.25, voice: 1 });

    // The old system restored the number on screen but never the gain.
    reloaded.unlockAudio();
    await settle();
    reloaded.playSfx("clue");
    reloaded.setMusic("lobby");
    await settle();
    const ctx = browser.ctx();
    expect(chain(ctx.playing("sfx/clue")[0])).toEqual([SFX.clue.gain, 0.25, 0.8]);
    expect(chain(ctx.playing("music/lobby")[0])).toEqual([MUSIC.lobby.gain, 1, 0.4, 0.8]);
  });

  it("stays muted after a reload", async () => {
    booth.setAudioPrefs({ muted: true });
    booth = await loadPage();
    const ctx = await unlocked();
    booth.playSfx("tap");
    booth.setMusic("lobby");
    booth.say("welcome");
    await settle();
    expect(ctx.sources).toHaveLength(0);
    expect(browser.fetchMock).not.toHaveBeenCalled();
  });

  it("inherits the old keys on the first read", async () => {
    browser.storage.set("sus.sound.muted", "true");
    browser.storage.set("sus.sound.volume", "0.375");
    booth = await loadPage();
    expect(booth.getAudioPrefs()).toEqual({ muted: true, music: 0.3, sfx: 0.45, voice: 0.5 });
  });

  it("prefers the new key over the old ones", async () => {
    browser.storage.set("sus.sound.muted", "true");
    booth.setAudioPrefs({ muted: false });
    booth = await loadPage();
    expect(booth.getAudioPrefs().muted).toBe(false);
  });

  it("survives corrupt storage and clamps values", async () => {
    browser.storage.set("sus.audio.prefs", "{oops");
    booth = await loadPage();
    expect(booth.getAudioPrefs()).toEqual({ muted: false, music: 0.6, sfx: 0.9, voice: 1 });
    booth.setAudioPrefs({ music: 7, sfx: -1, voice: Number.NaN });
    expect(booth.getAudioPrefs()).toEqual({ muted: false, music: 1, sfx: 0, voice: 1 });
  });

  it("works as an external store", () => {
    const listener = vi.fn();
    const unsubscribe = booth.subscribeAudioPrefs(listener);
    expect(booth.getAudioPrefs()).toBe(booth.getAudioPrefs());
    const before = booth.getAudioPrefs();
    booth.setAudioPrefs({ music: 0.1 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(booth.getAudioPrefs()).not.toBe(before);
    unsubscribe();
    booth.setAudioPrefs({ music: 0.2 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("changes a live volume at once", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    await settle();
    booth.setAudioPrefs({ music: 0.15 });
    expect(chain(ctx.playing("music/lobby")[0])[2]).toBe(0.15);
  });
});

describe("server", () => {
  it("does nothing, with a stable snapshot", async () => {
    vi.unstubAllGlobals();
    booth = await loadPage();
    booth.unlockAudio();
    booth.playSfx("tap");
    booth.setMusic("lobby");
    booth.say("welcome");
    booth.duck(100);
    booth.preload("lobby");
    booth.setAudioPrefs({ muted: true });
    expect(booth.getAudioPrefs()).toBe(booth.getServerAudioPrefs());
    expect(booth.getAudioPrefs().muted).toBe(false);
  });
});

describe("autoplay and visibility", () => {
  it("creates no context on import or before the gesture", async () => {
    booth.setMusic("lobby");
    booth.playSfx("tap");
    booth.preload("lobby");
    await settle();
    expect(FakeContext.instances).toHaveLength(0);
    expect(browser.fetchMock).not.toHaveBeenCalled();
  });

  it("drops early effects but starts the wanted music once unlocked", async () => {
    booth.playSfx("tap");
    booth.setMusic("lobby");
    const ctx = await unlocked();
    expect(ctx.playing("sfx/")).toHaveLength(0);
    expect(ctx.playing("music/lobby")).toHaveLength(1);
  });

  it("keeps trying on later gestures when the first one is not accepted", async () => {
    // A touch pointerdown is not a user activation, so the browser refuses it.
    FakeContext.allowed = false;
    booth.setMusic("lobby");
    const ctx = await unlocked();
    booth.playSfx("tap");
    await settle();
    expect(ctx.sources).toHaveLength(0);
    FakeContext.allowed = true;
    browser.win.dispatchEvent(new Event("pointerup"));
    await settle();
    expect(ctx.state).toBe("running");
    expect(ctx.playing("music/lobby")).toHaveLength(1);
    expect(ctx.playing("sfx/")).toHaveLength(0);
  });

  it("suspends with the tab, drops what is asked meanwhile and comes back", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    booth.say("welcome");
    await settle();
    browser.setVisibility("hidden");
    await settle();
    expect(ctx.state).toBe("suspended");
    expect(ctx.playing("voice/")).toHaveLength(0);
    booth.playSfx("gasp");
    booth.setMusic("vote");
    await settle();
    expect(ctx.playing("sfx/")).toHaveLength(0);
    browser.setVisibility("visible");
    await settle();
    expect(ctx.state).toBe("running");
    expect(ctx.playing("sfx/")).toHaveLength(0);
    expect(ctx.playing("music/").map((s) => s.url)).toEqual(["/audio/music/vote.mp3"]);
  });
});

describe("effects", () => {
  it("varies take and pitch, and skips decoder padding", async () => {
    const ctx = await unlocked();
    for (let i = 0; i < 8; i++) {
      booth.playSfx("tap");
      await settle();
    }
    expect(ctx.sources).toHaveLength(8);
    const urls = ctx.sources.map((s) => s.url);
    urls.slice(1).forEach((url, i) => expect(url).not.toBe(urls[i]));
    ctx.sources.forEach((s) => {
      expect(s.playbackRate.value).toBeGreaterThanOrEqual(0.95);
      expect(s.playbackRate.value).toBeLessThanOrEqual(1.05);
      expect(s.started?.offset).toBeCloseTo(0.01);
    });
  });

  it("honours gain, rate and delay", async () => {
    const ctx = await unlocked();
    ctx.currentTime = 5;
    booth.playSfx("drumroll", { gain: 0.5, rate: 1.2, delay: 0.3 });
    await settle();
    const [source] = ctx.sources;
    expect(source.started?.when).toBeCloseTo(5.3);
    expect(source.playbackRate.value).toBe(1.2);
    expect(chain(source)[0]).toBeCloseTo(SFX.drumroll.gain * 0.5);
  });

  it("climbs the podium in order and starts over next time", async () => {
    const ctx = await unlocked();
    for (let i = 0; i < 3; i++) booth.playSfx("podiumStep");
    await settle();
    ctx.currentTime = 60;
    booth.playSfx("podiumStep");
    await settle();
    expect(ctx.sources.map((s) => s.url.match(/-(\d)/)?.[1])).toEqual(["1", "2", "3", "1"]);
  });

  it("limits voices per effect and in total", async () => {
    const ctx = await unlocked();
    for (let i = 0; i < 9; i++) booth.playSfx("typing");
    await settle();
    expect(ctx.playing("typing")).toHaveLength(4);
    const ids: SfxId[] = ["tap", "join", "clue", "tomato", "applause", "laugh"];
    ids.forEach((id) => [1, 2, 3, 4].forEach(() => booth.playSfx(id)));
    await settle();
    expect(ctx.playing("sfx/")).toHaveLength(16);
  });

  it("drops an effect whose file arrives too late", async () => {
    const ctx = await unlocked();
    booth.playSfx("ballotReveal");
    ctx.currentTime = 2;
    await settle();
    expect(ctx.sources).toHaveLength(0);
  });

  it("downloads each file once", async () => {
    await unlocked();
    booth.playSfx("drumroll");
    booth.playSfx("drumroll");
    await settle();
    booth.playSfx("drumroll");
    await settle();
    expect(browser.fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("music", () => {
  it("loops between exact points and does not restart the same track", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    booth.setMusic("lobby");
    await settle();
    booth.setMusic("lobby");
    await settle();
    expect(ctx.sources).toHaveLength(1);
    const [source] = ctx.sources;
    expect(source.loop).toBe(true);
    expect(source.loopEnd - source.loopStart).toBeCloseTo(MUSIC.lobby.loopLength);
  });

  it("crossfades to the next track and fades out to nothing", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    await settle();
    ctx.currentTime = 10;
    booth.setMusic("debate", { fade: 2 });
    await settle();
    const [lobby, debate] = ctx.sources;
    expect(lobby.stoppedAt).toBe(12);
    expect(debate.stoppedAt).toBeNull();
    booth.setMusic(null, { fade: 1 });
    await settle();
    expect(debate.stoppedAt).toBe(11);
  });

  it("only plays the last track asked for while loading", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    booth.setMusic("tension");
    booth.setMusic("vote");
    await settle();
    expect(ctx.sources.map((s) => s.url)).toEqual(["/audio/music/vote.mp3"]);
  });

  it("does not leak the old phase's track when unmuting", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    await settle();
    booth.setAudioPrefs({ muted: true });
    booth.setMusic("vote");
    await settle();
    expect(ctx.playing("music/")).toHaveLength(0);
    booth.setAudioPrefs({ muted: false });
    await settle();
    expect(ctx.playing("music/").map((s) => s.url)).toEqual(["/audio/music/vote.mp3"]);
  });
});

describe("announcer", () => {
  it("speaks one line at a time over lowered music", async () => {
    const ctx = await unlocked();
    booth.setMusic("lobby");
    await settle();
    const duckOf = () => chain(ctx.playing("music/lobby")[0])[1];
    booth.say("welcome");
    await settle();
    expect(duckOf()).toBe(0.3);
    booth.say("deal");
    await settle();
    expect(ctx.playing("voice/").map((s) => s.url)).toEqual(["/audio/voice/deal.mp3"]);
    // The cut line ending must not lift the music under the new one.
    ctx.sources.find((s) => s.url.includes("welcome"))?.onended?.();
    expect(duckOf()).toBe(0.3);
    ctx.playing("voice/deal")[0].onended?.();
    expect(duckOf()).toBe(1);
  });

  it("goes silent for the dramatic pause and comes back", async () => {
    const ctx = await unlocked();
    booth.setMusic("vote");
    await settle();
    vi.useFakeTimers();
    const duckOf = () => chain(ctx.playing("music/vote")[0])[1];
    booth.duck(500);
    expect(duckOf()).toBe(0);
    vi.advanceTimersByTime(400);
    expect(duckOf()).toBe(0);
    vi.advanceTimersByTime(200);
    expect(duckOf()).toBe(1);
  });
});

describe("failures", () => {
  it("stays quiet when Web Audio is missing or refuses to start", async () => {
    Object.assign(browser.win, { AudioContext: undefined });
    expect(() => booth.unlockAudio()).not.toThrow();
    Object.assign(browser.win, {
      AudioContext: class {
        constructor() {
          throw new Error("no device");
        }
      },
    });
    expect(() => booth.unlockAudio()).not.toThrow();
    expect(() => booth.playSfx("tap")).not.toThrow();
  });

  it("stays quiet on network errors and tries again later", async () => {
    const ctx = await unlocked();
    browser.fetchMock.mockRejectedValueOnce(new Error("offline"));
    booth.playSfx("drumroll");
    await settle();
    expect(ctx.sources).toHaveLength(0);
    booth.playSfx("drumroll");
    await settle();
    expect(ctx.playing("drumroll")).toHaveLength(1);
  });

  it("keeps the new volume in memory when storage is blocked", () => {
    browser.win.localStorage.setItem = () => {
      throw new Error("blocked");
    };
    expect(() => booth.setAudioPrefs({ music: 0.2 })).not.toThrow();
    expect(booth.getAudioPrefs().music).toBe(0.2);
  });
});

describe("files", () => {
  const root = path.resolve(__dirname, "../../../../public");
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => `letter${letter}` as LineId);
  const grouped = Object.values(GROUPS).flatMap((group) => group.lines);
  const lines = [...grouped, ...letters];
  const wanted = [
    ...(Object.keys(SFX) as SfxId[]).flatMap(sfxUrls),
    ...(Object.keys(MUSIC) as MusicId[]).map(musicUrl),
    ...lines.map(lineUrl),
  ];

  it("has every file the manifest names, and no leftovers", () => {
    expect(wanted.filter((url) => !existsSync(path.join(root, url)))).toEqual([]);
    const onDisk = ["sfx", "music", "voice"].flatMap((dir) =>
      readdirSync(path.join(root, "audio", dir)).map((file) => `/audio/${dir}/${file}`),
    );
    expect(onDisk.filter((url) => !wanted.includes(url))).toEqual([]);
  });

  it("leaves the letters out of every group: a round only needs one", () => {
    expect(grouped.filter((id) => letters.includes(id))).toEqual([]);
  });

  it("stays under 6 MB", () => {
    const total = wanted.reduce((sum, url) => sum + statSync(path.join(root, url)).size, 0);
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });
});
