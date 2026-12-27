import { expect, test } from "vitest";
import { PHASE_IDS } from "../../../convex/game/types";
import { titleFor } from "../titles";

test("the bar on top never tells the impostor from the rest", () => {
  for (const phase of PHASE_IDS) expect(titleFor(phase, "impostor")).toBe(titleFor(phase, "crew"));
});

test("a juror is never told to answer", () => {
  expect(titleFor("answering", "juror")).toBe("No júri");
});
