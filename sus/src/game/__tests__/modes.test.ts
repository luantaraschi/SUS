import { expect, test } from "vitest";
import { MODES as RULES } from "../../../convex/game/modes/index";
import { knockoutMinutes, packSize, sayKnockout, summarize } from "../lobby/format";
import type { RoomSettings } from "../../../convex/game/types";
import { modeInfo, MODES } from "../modes";
import { AWARDS } from "../phases/finale/standings";

test.each(MODES)("$id tells the screens the same as its rules", ({ id, content, susIsUnaware = false, isKnockout = false, hasCity = false, settings }) => {
  const rules = RULES[id];
  expect(content).toBe(rules.content);
  expect(susIsUnaware).toBe(rules.impostorIsUnaware);
  expect(isKnockout).toBe(rules.isKnockout ?? false);
  expect(hasCity).toBe("night" in rules.phases);
  // Lives in place of rounds, and nobody to call an impostor.
  expect(settings.includes("lives")).toBe(isKnockout);
  expect(settings.includes("rounds")).toBe(!isKnockout);
  // How many killers a city has comes from its size.
  expect(settings.includes("impostors")).toBe(!isKnockout && !hasCity);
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

test("a knockout tells the host how long it takes, for the table that is there", () => {
  const settings = { lives: 3, rounds: 5, impostors: 1, discussionTime: 120 } as RoomSettings;
  // Between (people - 1) x lives rounds of two minutes and people x lives - 1 of three.
  expect(knockoutMinutes(8, settings)).toEqual([40, 70]);
  expect(sayKnockout(8, settings)).toBe("40 min a 1h10");
  expect(sayKnockout(12, { ...settings, lives: 5 })).toBe("1h50 a 2h55");
  expect(sayKnockout(4, { ...settings, lives: 1 })).toBe("5 a 10 min");
  // Whoever is alone in the lobby reads the smallest table there is.
  expect(sayKnockout(1, settings)).toBe(sayKnockout(3, settings));
  // The debate is the other knob that shortens it.
  expect(knockoutMinutes(8, { ...settings, discussionTime: 30 })[1]).toBeLessThan(70);
  expect(summarize(modeInfo("letter"), settings, null, 8)).toEqual(["3 vidas cada", "40 min a 1h10"]);
  expect(summarize(modeInfo("letter"), { ...settings, lives: 1 }, null, 8)[0]).toBe("1 vida cada");
  expect(summarize(modeInfo("question"), settings, null, 8)[0]).toBe("5 rodadas, 1 SUS");
});

test("orders are counted one by one, and the ticket says how many gestures a round has", () => {
  const three = modeInfo("three");
  expect([packSize(1, three), packSize(51, three)]).toEqual(["1 ordem", "51 ordens"]);
  const settings = { rounds: 3, impostors: 1, gestures: 1 } as RoomSettings;
  expect(summarize(three, settings, null, 8)).toEqual(["3 rodadas, 1 SUS", "1 gesto por rodada"]);
  expect(summarize(three, { ...settings, gestures: 4 }, null, 8)[1]).toBe("4 gestos por rodada");
});
