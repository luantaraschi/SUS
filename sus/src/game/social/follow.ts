"use client";

/**
 * Keeps overlay pieces glued to puppets that walk between screens.
 *
 * One shared loop reads every rect, then writes every transform. It runs per
 * frame only while something moves; once still it checks a few times a second,
 * and with nothing to follow it does not run at all.
 */
export type Placement =
  /** Speech over the head, kept inside the screen, stacked if it collides. */
  | "bubble"
  /** A placard held up beside the head. */
  | "placard"
  /** Centred on the face. */
  | "face"
  /** Just above the head. */
  | "crown";

type Follower = { playerId: string; placement: Placement; quiet: boolean; written: string };
type Box = { left: number; top: number; width: number; height: number };

const CALM_FRAMES = 20;
const CALM_CHECK_MS = 140;
const MARGIN = 10;
const TAIL_INSET = 18;
/** Bubbles rest on the forehead, not above it: buttons live up there. */
const HEAD_ROOM = 0.16;
const MAX_CORD = 64;

const followers = new Map<HTMLElement, Follower>();
let frame = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let still = 0;

/** The puppet on screen, or null when the person is off stage. */
export function puppetOf(playerId: string): HTMLElement | null {
  const spots = document.querySelectorAll<HTMLElement>(`[data-player-id="${CSS.escape(playerId)}"]`);
  // While a phase fades out its puppets linger; the newest one is the real one.
  for (let i = spots.length - 1; i >= 0; i--) {
    const puppet = spots[i].querySelector<HTMLElement>(".puppet") ?? spots[i];
    const box = puppet.getBoundingClientRect();
    if (box.width > 0 && box.bottom > 0 && box.top < window.innerHeight) return puppet;
  }
  return null;
}

/** Where people without a puppet speak from: under the chat tab. */
function wingsTop() {
  const panel = document.querySelector("[data-social-panel]") ?? document.querySelector("[data-social-tab]");
  return (panel?.getBoundingClientRect().bottom ?? 60) + 14;
}

const hits = (a: Box, b: Box) =>
  a.left < b.left + b.width + 4 && b.left < a.left + a.width + 4 && a.top < b.top + b.height + 4 && b.top < a.top + a.height + 4;

/** Slides a bubble off its neighbour while the tail can still reach its owner. */
function sidestep(box: Box, centre: number, vw: number, taken: readonly Box[]) {
  const blocker = taken.find((entry) => hits(box, entry));
  if (!blocker) return;
  const home = box.left;
  for (const left of [blocker.left + blocker.width + 5, blocker.left - box.width - 5]) {
    const reaches = centre >= left + TAIL_INSET && centre <= left + box.width - TAIL_INSET;
    const fits = left >= MARGIN && left + box.width <= vw - MARGIN;
    box.left = left;
    if (reaches && fits && !taken.some((entry) => hits(box, entry))) return;
  }
  box.left = home;
}

function place() {
  const seen = new Map<string, DOMRect | null>();
  const jobs: { el: HTMLElement; follower: Follower; anchor: DOMRect | null; width: number; height: number }[] = [];
  let wings: number | null = null;
  let moved = false;

  for (const [el, follower] of followers) {
    let anchor = seen.get(follower.playerId);
    if (anchor === undefined) {
      anchor = puppetOf(follower.playerId)?.getBoundingClientRect() ?? null;
      seen.set(follower.playerId, anchor);
    }
    const spot = anchor ? "stage" : "wings";
    if (el.dataset.spot !== spot) el.dataset.spot = spot;
    if (!anchor) wings ??= wingsTop();
    jobs.push({ el, follower, anchor, width: el.offsetWidth, height: el.offsetHeight });
  }

  // "..." gives way to words.
  jobs.sort((a, b) => Number(a.follower.quiet) - Number(b.follower.quiet));
  const taken: Box[] = [];
  const vw = window.innerWidth;
  const clampX = (x: number, width: number) => Math.max(MARGIN, Math.min(vw - width - MARGIN, x));

  for (const { el, follower, anchor, width, height } of jobs) {
    let x: number;
    let y: number;
    let size = "";
    let tail = 0;
    let cord = 0;
    let below = false;

    if (!anchor) {
      x = vw - width - MARGIN;
      y = wings ?? 0;
      wings = y + height + 8;
    } else {
      const centre = anchor.left + anchor.width / 2;
      if (follower.placement === "bubble") {
        const head = anchor.top + anchor.height * HEAD_ROOM;
        const box = { left: clampX(centre - width / 2, width), top: head - height - 8, width, height };
        below = box.top < 64;
        if (below) box.top = anchor.bottom + 26;
        const wanted = box.top;
        sidestep(box, centre, vw, taken);
        // Two rows of people talking at once: the later one climbs over, but
        // never so far that it loses its owner. Past that it covers the older.
        for (let tries = 0; tries < 4; tries++) {
          const other = taken.find((entry) => hits(box, entry));
          if (!other) break;
          box.top = below ? other.top + other.height + 8 : other.top - height - 8;
          if (box.top < 64 || Math.abs(box.top - wanted) > MAX_CORD) {
            box.top = wanted;
            break;
          }
        }
        taken.push(box);
        x = box.left;
        y = box.top;
        cord = Math.abs(wanted - box.top);
        tail = Math.max(TAIL_INSET, Math.min(width - TAIL_INSET, centre - x));
      } else if (follower.placement === "placard") {
        const side = Math.max(46, Math.min(96, anchor.width * 0.62));
        size = `${Math.round(side)}px`;
        // Held on the side of the head that has room.
        const right = anchor.left + anchor.width * 0.72 + side / 2 < vw - 4;
        x = anchor.left + anchor.width * (right ? 0.76 : 0.24) - side / 2;
        y = anchor.top + anchor.height * 0.12 - side * 0.5;
      } else {
        const side = anchor.width * (follower.placement === "face" ? 1 : 0.66);
        size = `${Math.round(side)}px`;
        x = centre - side / 2;
        y = follower.placement === "face" ? anchor.top + anchor.height * 0.52 - side / 2 : anchor.top + anchor.height * 0.14 - side * 0.78;
      }
    }

    const next = [x.toFixed(1), y.toFixed(1), size, tail.toFixed(1), cord.toFixed(1), below].join();
    if (next === follower.written) continue;
    follower.written = next;
    moved = true;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (size) el.style.width = el.style.height = size;
    else if (follower.placement !== "bubble") el.style.width = el.style.height = "";
    if (follower.placement === "bubble") {
      el.style.setProperty("--tail", `${tail}px`);
      el.style.setProperty("--cord", String(Math.round(cord)));
      el.dataset.side = below ? "below" : "above";
    }
    el.style.visibility = "visible";
  }
  return moved;
}

function tick() {
  frame = 0;
  still = place() ? 0 : still + 1;
  if (followers.size === 0) return;
  if (still < CALM_FRAMES) frame = requestAnimationFrame(tick);
  else timer = setTimeout(wake, CALM_CHECK_MS, false);
}

function wake(hot = true) {
  clearTimeout(timer);
  if (hot) still = 0;
  if (!frame && followers.size > 0) frame = requestAnimationFrame(tick);
}
const wakeUp = () => wake();

/** Positions `el` (fixed at 0,0) over the player until the returned stop is called. */
export function follow(el: HTMLElement, playerId: string, placement: Placement, quiet = false) {
  if (followers.size === 0) {
    window.addEventListener("resize", wakeUp);
    window.addEventListener("scroll", wakeUp, { capture: true, passive: true });
  }
  followers.set(el, { playerId, placement, quiet, written: "" });
  place(); // before paint, so nothing flashes in the corner
  wake();
  return () => {
    followers.delete(el);
    if (followers.size > 0) return wake();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    window.removeEventListener("resize", wakeUp);
    window.removeEventListener("scroll", wakeUp, { capture: true });
  };
}
