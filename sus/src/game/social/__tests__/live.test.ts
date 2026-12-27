import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlayerId, StageEvent } from "../../../../convex/game/types";

const playSfx = vi.hoisted(() => vi.fn());
vi.mock("@/director/audio", () => ({ playSfx }));
vi.mock("@/director/clock", () => ({ serverNow: () => Date.now() }));

import { narrate } from "../catalog";
import { clearStage, createIntake, perform } from "../live";

const me = "me" as PlayerId;
const bia = "bia" as PlayerId;
const event = (id: string, patch: Partial<StageEvent> = {}): StageEvent => ({
  id,
  playerId: bia,
  kind: "text",
  text: "oi",
  targetId: null,
  sentAt: Date.now(),
  isGhostly: false,
  ...patch,
});

describe("social intake", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    vi.stubGlobal("document", { hidden: false });
    playSfx.mockClear();
  });
  afterEach(() => {
    clearStage();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("does not replay what happened before the screen opened", () => {
    const intake = createIntake((id) => id === me);
    intake.take([event("1")]);
    expect(playSfx).not.toHaveBeenCalled();
  });

  it("plays each new event once", () => {
    const intake = createIntake((id) => id === me);
    intake.take([]);
    intake.take([event("1")]);
    vi.advanceTimersByTime(1000);
    intake.take([event("1")]);
    expect(playSfx).toHaveBeenCalledTimes(1);
  });

  it("skips the echo of a tap that already played, and only that one", () => {
    const intake = createIntake((id) => id === me);
    intake.take([]);
    intake.expect("throw");
    const mine = event("1", { playerId: me, kind: "throw", text: "tomato", targetId: bia });
    intake.take([mine]);
    expect(playSfx).not.toHaveBeenCalled();
    // Sent from another tab: nothing was expected here.
    intake.take([mine, { ...mine, id: "2" }]);
    expect(playSfx).toHaveBeenCalledTimes(1);
  });

  it("drops stale events and those that arrive in a hidden tab", () => {
    const intake = createIntake((id) => id === me);
    intake.take([]);
    intake.take([event("1", { sentAt: Date.now() - 60_000 })]);
    vi.stubGlobal("document", { hidden: true });
    intake.take([event("2")]);
    expect(playSfx).not.toHaveBeenCalled();
  });

  it("ignores ids this version does not know", () => {
    expect(perform({ kind: "emoji", text: "nope", playerId: bia, targetId: null }, false)).toBeNull();
    expect(perform({ kind: "throw", text: "nope", playerId: bia, targetId: me }, false)).toBeNull();
  });
});

it("narrates throws with both names", () => {
  const names = (id: PlayerId | null) => (id === me ? "Luan" : "Bia");
  expect(narrate(event("1", { kind: "throw", text: "tomato", targetId: me }), names)).toBe("Bia jogou um tomate em Luan");
});
