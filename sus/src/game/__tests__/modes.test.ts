import { expect, test } from "vitest";
import { MODES as RULES } from "../../../convex/game/modes/index";
import type { RoomSettings } from "../../../convex/game/types";
import { packSize, summarize } from "../lobby/format";
import { modeInfo, MODES } from "../modes";
import { AWARDS } from "../phases/finale/standings";

test.each(MODES)("$id tells the screens the same as its rules", ({ id, content, susIsUnaware = false, settings }) => {
  const rules = RULES[id];
  expect(content).toBe(rules.content);
  expect(susIsUnaware).toBe(rules.impostorIsUnaware);
  expect(settings.includes("lastChance")).toBe("guess" in rules.phases);
  expect(settings.includes("masterId")).toBe(rules.hasMaster);
  expect(settings.includes("gestures")).toBe(rules.itemsPerRound !== undefined);
});

test("a pack of sisters is counted in pairs, and what the SUS steals is still a word", () => {
  const sister = modeInfo("sister");
  expect([packSize(1, sister), packSize(120, sister)]).toEqual(["1 par", "120 pares"]);
  expect(packSize(120, modeInfo("word"))).toBe("120 palavras");
  expect(AWARDS.wordThief.fact(2, sister.secret)).toBe("roubou 2 palavras");
});

test("a ruler is counted in scales, and what the SUS steals is a number", () => {
  const scale = modeInfo("scale");
  expect([packSize(1, scale), packSize(60, scale)]).toEqual(["1 escala", "60 escalas"]);
  expect(AWARDS.wordThief.fact(2, scale.secret)).toBe("roubou 2 números");
});

test("orders are counted one by one, and the ticket says how many gestures a round has", () => {
  const three = modeInfo("three");
  expect([packSize(1, three), packSize(51, three)]).toEqual(["1 ordem", "51 ordens"]);
  const settings = { rounds: 3, impostors: 1, gestures: 1 } as RoomSettings;
  expect(summarize(three, settings, null)).toEqual(["3 rodadas, 1 SUS", "1 gesto por rodada"]);
  expect(summarize(three, { ...settings, gestures: 4 }, null)[1]).toBe("4 gestos por rodada");
});
