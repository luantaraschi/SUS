import { vi } from "vitest";

/** Just enough Web Audio to observe what the booth plays, and when. */

export class FakeParam {
  value = 1;
  cancelScheduledValues() {}
  setValueAtTime(value: number) {
    this.value = value;
  }
  linearRampToValueAtTime(value: number) {
    this.value = value;
  }
}

class FakeNode {
  outputs: unknown[] = [];
  connect<T>(target: T): T {
    this.outputs.push(target);
    return target;
  }
  disconnect() {
    this.outputs = [];
  }
}

export class FakeGain extends FakeNode {
  gain = new FakeParam();
}

export type FakeBuffer = { url: string; sampleRate: number; getChannelData: () => Float32Array };

export class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  playbackRate = new FakeParam();
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started: { when: number; offset: number } | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  constructor(private ctx: FakeContext) {
    super();
  }
  start(when = 0, offset = 0) {
    this.started = { when, offset };
  }
  stop(when = this.ctx.currentTime) {
    this.stoppedAt = when;
  }
  get url() {
    return this.buffer?.url ?? "";
  }
}

export class FakeContext extends EventTarget {
  static instances: FakeContext[] = [];
  /** When false, resume() is refused, as before a real user gesture. */
  static allowed = true;
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {};
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  constructor() {
    super();
    FakeContext.instances.push(this);
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createDynamicsCompressor() {
    const names = ["threshold", "knee", "ratio", "attack", "release"];
    return Object.assign(new FakeNode(), Object.fromEntries(names.map((name) => [name, new FakeParam()])));
  }
  createBufferSource() {
    const source = new FakeSource(this);
    this.sources.push(source);
    return source;
  }
  async decodeAudioData(data: { url: string }): Promise<FakeBuffer> {
    // 10 ms of decoder padding, then sound.
    const samples = new Float32Array(1000).fill(0.5).fill(0, 0, 100);
    return { url: data.url, sampleRate: 10_000, getChannelData: () => samples };
  }
  private become(state: AudioContextState) {
    if (this.state === state) return;
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
  async resume() {
    if (FakeContext.allowed) this.become("running");
  }
  async suspend() {
    this.become("suspended");
  }
  playing(part: string) {
    return this.sources.filter((s) => s.started && s.stoppedAt === null && s.url.includes(part));
  }
}

export function installBrowser(storage = new Map<string, string>()) {
  FakeContext.instances = [];
  FakeContext.allowed = true;
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  };
  const win = Object.assign(new EventTarget(), { AudioContext: FakeContext, localStorage });
  const fetchMock = vi.fn(async (url: string) => ({ ok: true, status: 200, arrayBuffer: async () => ({ url }) }));
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("fetch", fetchMock);
  return {
    storage,
    fetchMock,
    win,
    ctx: () => FakeContext.instances[0],
    setVisibility(state: "visible" | "hidden") {
      doc.visibilityState = state;
      doc.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

/** Lets pending loads settle. */
export async function settle() {
  for (let i = 0; i < 25; i++) await Promise.resolve();
}
