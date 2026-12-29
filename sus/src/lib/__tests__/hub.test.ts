import { expect, test } from "vitest";
import { HUB_URL, hubRoomUrl, readHubCode } from "../hub";

test("only four letters make a hub code", () => {
  expect(readHubCode("PPVD")).toBe("PPVD");
  expect(readHubCode("ppvd")).toBe("PPVD");
  for (const bad of ["", "PPV", "PPVDA", "PP1D", "ÁBCD", "PPVD\n", "../x", "//ev", "https://evil.example", undefined, null, ["PPVD"]]) {
    expect(readHubCode(bad)).toBeNull();
  }
});

test("the way back is always on the hub's own address", () => {
  expect(new URL(hubRoomUrl("PPVD")).origin).toBe(new URL(HUB_URL).origin);
  expect(hubRoomUrl("PPVD")).toBe(`${HUB_URL}/PPVD`);
});
