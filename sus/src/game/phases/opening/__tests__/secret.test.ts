import { expect, test } from "vitest";
import type { MyRoundView } from "../../../../../convex/game/types";
import { sayCard, secretCopy } from "../secret";

const view = (role: MyRoundView["role"], secret: MyRoundView["secret"]): MyRoundView => ({
  role,
  secret,
  isReady: false,
  answer: null,
  voteTargetId: null,
  impostorIds: null,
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
