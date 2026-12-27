import { expect, test } from "vitest";
import type { MyRoundView, PlayerId } from "../../../../../convex/game/types";
import { susOrder } from "../../../../../convex/game/orders";
import { sayCard, secretCopy } from "../secret";

const view = (role: MyRoundView["role"], secret: MyRoundView["secret"]): MyRoundView => ({
  role,
  secret,
  isReady: false,
  answer: null,
  voteTargetId: null,
  impostorIds: null,
  hasLeft: false,
  city: null,
});
const read = (my: MyRoundView, mode: Parameters<typeof secretCopy>[1]) => {
  const copy = secretCopy(my, mode, String);
  return copy && [copy.lead, copy.text, copy.foot];
};

test("each mode names its own secret", () => {
  expect(read(view("crew", { kind: "word", text: "Pão" }), "word")?.[0]).toBe("A palavra é");
  expect(read(view("crew", { kind: "word", text: "Casa" }), "draw")?.[0]).toBe("O tema é");
  expect(read(view("crew", { kind: "question", text: "Quantas?" }), "question")?.[0]).toBe("Sua pergunta");
});

test("where the SUS does not know, no card claims to hold the word of the table", () => {
  const [table, odd] = ["Praia", "Piscina"].map((text) => read(view("crew", { kind: "word", text }), "sister"));
  expect(table?.[0]).toBe("Sua palavra");
  expect([odd?.[0], odd?.[2]]).toEqual([table?.[0], table?.[2]]);
});

test("the SUS reads advice that fits the mode, with a hint and without", () => {
  expect(read(view("impostor", { kind: "hint", text: "Família" }), "draw")).toEqual(["Você é o SUS", "Família", "Isso é só uma dica. Risque com convicção."]);
  expect(read(view("impostor", null), "draw")).toEqual(["Você é o SUS", "Sem dica", "Olhe os traços e finja que sabe."]);
  expect(read(view("impostor", null), "word")).toEqual(["Você é o SUS", "Sem dica", "Ouça bem e finja que sabe."]);
});

test("on a ruler the table reads its number, and the SUS the stretch around it", () => {
  const scale = { topic: "Comida", low: "horrível", high: "perfeita" };
  const ruler = (my: MyRoundView) => secretCopy(my, "scale", String, scale)?.ruler;
  expect(ruler(view("crew", { kind: "word", text: "7" }))).toEqual({ scale, mark: 7, stretch: null });
  expect(ruler(view("impostor", { kind: "hint", text: "Entre 4 e 8" }))).toEqual({ scale, mark: null, stretch: { from: 4, to: 8 } });
  expect(ruler(view("impostor", null))).toEqual({ scale, mark: null, stretch: null });
  expect(sayCard(secretCopy(view("crew", { kind: "word", text: "7" }), "scale", String, scale)!)).toBe(
    "O número é. 7. Comida, de horrível a perfeita. Dê exemplos. O número, nunca.",
  );
});

test("in the city every card has the same shape, and none is ever green", () => {
  const city = (role: MyRoundView["role"], patch: Partial<NonNullable<MyRoundView["city"]>> = {}): MyRoundView => ({
    ...view(role, null),
    city: { isGhost: false, pickId: null, lastPickId: null, votedNobody: false, partnerIds: [], partnerPicks: [], findings: [], hauntReadyAt: null, ...patch },
  });
  const read = (my: MyRoundView) => secretCopy(my, "city", String, null, "me")!;
  const [ana, bia, caio] = ["Ana", "Bia", "Caio"] as PlayerId[];
  const cards = (["crew", "impostor", "angel", "detective"] as const).map((role) => read(city(role)));
  expect(cards.map(({ text }) => text)).toEqual(["Cidadão", "Assassino", "Anjo", "Detetive"]);
  for (const card of cards) {
    expect(card.lead).toBe("Seu papel");
    expect(card.news).toBeTruthy();
    expect(card.isSus).toBe(false);
    expect(Object.keys(card).sort()).toEqual(Object.keys(cards[0]).sort());
  }
  // What only one of them may read.
  expect(read(city("impostor", { partnerIds: [bia] })).news).toContain("Bia");
  expect(read(city("impostor", { partnerIds: [bia], pickId: bia })).news).toContain("Troque a casa");
  expect(read(city("detective", { findings: [{ night: 1, targetId: caio, isKiller: true }] })).news).toContain("Caio É ASSASSINO");
  expect(read(city("angel", { lastPickId: ana, pickId: ana })).news).toContain("de novo não vale");
  expect(read(city("crew", { isGhost: true })).lead).toBe("Você era");
});

test("side by side on a sofa, the card of the SUS weighs the same as any other", () => {
  const table = secretCopy(view("crew", { kind: "word", text: "Aponte para quem chega atrasado" }), "three", String);
  const sus = secretCopy(view("impostor", { kind: "hint", text: susOrder("point") }), "three", String);
  expect([table?.lead, sus?.lead]).toEqual(["A ordem é", "Você é o SUS"]);
  // Same layout and no green: only the words tell them apart.
  expect([sus?.isSus, sus?.isQuestion]).toEqual([table?.isSus, table?.isQuestion]);
  expect(Math.abs((sus?.foot.length ?? 0) - (table?.foot.length ?? 0))).toBeLessThan(8);
});
