import { expect, test } from "vitest";
import { spotFor } from "../spot";

const button = (left: number, top: number) => ({ left, top, width: 96, height: 64, right: left + 96, bottom: top + 64 });
const SCREENS = [[320, 568], [568, 320], [667, 375], [844, 390], [390, 844], [1280, 720]] as const;

test("the peeked card is all on the screen, wherever the button is", () => {
  for (const [width, height] of SCREENS) {
    for (let left = 0; left <= width - 96; left += 16) {
      for (let top = 0; top <= height - 64; top += 16) {
        const spot = spotFor(button(left, top), { width, height });
        const at = `${width}x${height} ${left},${top}`;
        expect(Math.min(spot.left, spot.top), at).toBeGreaterThanOrEqual(8);
        expect(spot.left + spot.width, at).toBeLessThanOrEqual(width - 8);
        expect(spot.top + spot.height, at).toBeLessThanOrEqual(height - 8);
      }
    }
  }
});

test("above the thumb while there is room, and beside it on a phone lying down", () => {
  expect(spotFor(button(147, 700), { width: 390, height: 844 }).top).toBe(700 - 211 - 14);
  const beside = spotFor(button(400, 225), { width: 568, height: 320 });
  expect(beside.left + beside.width).toBeLessThanOrEqual(400);
});
