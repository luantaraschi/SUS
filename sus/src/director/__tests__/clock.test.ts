import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => void vi.useRealTimers());

it("follows the server however wrong the phone is, and trusts the fastest answer", async () => {
  const { serverNow, syncClock } = await import("../clock");
  const ahead = 300_000;
  const trips = [400, 40, 900];
  await syncClock(async () => {
    const trip = trips.shift()!;
    vi.setSystemTime(Date.now() + trip);
    // Slow answers are also lopsided: all the delay is on the way back.
    return Date.now() - trip + ahead;
  });
  expect(Math.abs(serverNow() - Date.now() - ahead)).toBeLessThanOrEqual(20);
});

it("keeps the last good clock when the connection drops", async () => {
  const { serverNow, syncClock } = await import("../clock");
  await syncClock(async () => Date.now() + 5000);
  await syncClock(async () => Promise.reject(new Error("offline")));
  expect(serverNow() - Date.now()).toBe(5000);
});
