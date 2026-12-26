import { expect, test } from "vitest";
import type { MyRoundView } from "../../../../../convex/game/types";
import { secretCopy } from "../secret";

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
