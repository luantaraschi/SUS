/** Small imperative motion helpers, on the Web Animations API. */

export const EASE_STAGE = "cubic-bezier(0.22, 1, 0.36, 1)";
export const EASE_FALL = "cubic-bezier(0.55, 0, 0.85, 0.4)";
export const EASE_POP = "cubic-bezier(0.34, 1.56, 0.64, 1)";

export function prefersCalm() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Runs a one-off animation and resolves when it ends, also if it is cancelled. */
export async function play(
  el: Element | null | undefined,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Promise<void> {
  if (!el || prefersCalm()) return;
  try {
    await el.animate(keyframes, options).finished;
  } catch {
    // Cancelled: the element left the screen.
  }
}

/** Something landed here: a quick squash that rests on its base. */
export function thump(el: Element | null | undefined, amount = 0.07) {
  void play(
    el,
    [
      { transform: "scale(1, 1)" },
      { transform: `scale(${1 + amount}, ${1 - amount})`, offset: 0.25 },
      { transform: `scale(${1 - amount / 2}, ${1 + amount / 2})`, offset: 0.6 },
      { transform: "scale(1, 1)" },
    ],
    { duration: 340, easing: "ease-out" },
  );
}
