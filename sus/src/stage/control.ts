/**
 * Imperative control of the single, persistent set.
 *
 * State lives in data attributes on <html> and CSS reacts to it, so a light
 * change never re-renders React. Call these from effects and event handlers.
 */
export type Light = "warm" | "suspense" | "sus" | "party" | "out" | "night" | "dawn";
export type Camera = "wide" | "close" | "tight";
export type BurstKind = "confetti" | "fluff" | "ballots";

export type BurstDetail = {
  kind: BurstKind;
  /** Viewport px. Defaults to the top centre. */
  x: number;
  y: number;
  amount: number;
  colors?: string[];
};

export const BURST_EVENT = "stage:burst";
export const SHAKE_EVENT = "stage:shake";

function root() {
  return typeof document === "undefined" ? null : document.documentElement;
}

export const stage = {
  light(light: Light) {
    const el = root();
    if (el) el.dataset.light = light;
  },
  camera(camera: Camera) {
    const el = root();
    if (el) el.dataset.camera = camera;
  },
  curtain(state: "open" | "closed") {
    const el = root();
    if (!el) return;
    // Until the first command the opening plays in CSS alone. Let it finish.
    if (state === "open" && !el.dataset.curtain) return;
    el.dataset.curtain = state;
  },
  shake() {
    window.dispatchEvent(new Event(SHAKE_EVENT));
  },
  burst(kind: BurstKind, options: Partial<Omit<BurstDetail, "kind">> = {}) {
    const detail: BurstDetail = {
      kind,
      x: options.x ?? window.innerWidth / 2,
      y: options.y ?? -10,
      amount: options.amount ?? 60,
      colors: options.colors,
    };
    window.dispatchEvent(new CustomEvent(BURST_EVENT, { detail }));
  },
  /** Back to the resting state: warm light, wide shot, curtain open. */
  reset() {
    stage.light("warm");
    stage.camera("wide");
    stage.curtain("open");
  },
};

/** Curtain travel, in ms. Keep in step with .curtain-panel in globals.css. */
export const CURTAIN_MS = { close: 700, open: 950 } as const;

/** Phone vibration; silently ignored where unsupported. */
export function buzz(pattern: number | number[]) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  // Chrome logs an error for every buzz before the first tap on the page.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some embedded browsers throw instead of ignoring it.
  }
}
