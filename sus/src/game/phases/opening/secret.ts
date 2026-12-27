import type { ModeId, MyRoundView } from "../../../../convex/game/types";
import { readHint, type Scale } from "../../../../convex/game/scale";
import { cityCopy } from "../../city/roles";
import { capitalize, modeInfo } from "../../modes";

export type SecretCopy = {
  lead: string;
  text: string;
  foot: string;
  /** The only thing that turns the card green, where the mode lets it. */
  isSus: boolean;
  /** Set as a sentence instead of as one big word. */
  isQuestion: boolean;
  /** The city: a last line, under a rule, with what this person learned so far. */
  news?: string;
  /** Zero to ten: the ruler on the card, with what this person knows of it. */
  ruler?: { scale: Scale; mark: number | null; stretch: { from: number; to: number } | null };
};

/** What is written on the card. Null when this person has nothing to peek at. */
export function secretCopy(my: MyRoundView, modeId: ModeId, nameOf: (id: string) => string, scale: Scale | null = null, meId?: string): SecretCopy | null {
  if (my.city) return cityCopy(my, nameOf, meId);
  const copy = writtenOn(my, modeId, nameOf);
  if (!copy || !scale) return copy;
  const { kind, text } = my.secret ?? {};
  return {
    ...copy,
    ruler: { scale, mark: kind === "word" ? Number(text) : null, stretch: kind === "hint" ? readHint(text ?? "") : null },
  };
}

/** The card, for whoever cannot see it. */
export function sayCard({ lead, text, foot, news, ruler }: SecretCopy) {
  const { topic, low, high } = ruler?.scale ?? {};
  return `${lead}. ${text}. ${ruler ? `${topic}, de ${low} a ${high}. ` : ""}${foot}${news ? ` ${news}` : ""}`;
}

function writtenOn(my: MyRoundView, modeId: ModeId, nameOf: (id: string) => string): SecretCopy | null {
  const text = my.secret?.text ?? "";
  const isQuestion = my.secret?.kind === "question";
  const { cardLead, cardFoot, susFoot, secret, susIsUnaware, isSentence = false } = modeInfo(modeId);

  if (my.role === "master") {
    if (!my.impostorIds?.length) return null;
    const names = my.impostorIds.map((id) => nameOf(id)).join(" e ");
    return { lead: `SUS: ${names}`, text: text || "Só você sabe", foot: "Bico calado.", isSus: true, isQuestion };
  }
  if (my.role === "impostor") {
    const foot = text ? susFoot.hinted : (susFoot.blind ?? "");
    return { lead: "Você é o SUS", text: text || "Sem dica", foot, isSus: !isSentence, isQuestion: isQuestion || isSentence };
  }
  if (my.role !== "crew" || !text) return null;
  // "The word is" would be a lie on one of the cards, and nobody knows on whose.
  const lead = isQuestion ? "Sua pergunta" : susIsUnaware ? (cardLead ?? "Sua palavra") : `${capitalize(secret.the)} é`;
  return { lead, text, foot: cardFoot, isSus: false, isQuestion: isQuestion || isSentence };
}
