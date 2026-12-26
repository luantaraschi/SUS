import type { ModeId, MyRoundView } from "../../../../convex/game/types";
import { capitalize, modeInfo } from "../../modes";

export type SecretCopy = {
  lead: string;
  text: string;
  foot: string;
  /** The only thing that turns the card green. */
  isSus: boolean;
  isQuestion: boolean;
};

/** What is written on the card. Null when this person has nothing to peek at. */
export function secretCopy(my: MyRoundView, modeId: ModeId, nameOf: (id: string) => string): SecretCopy | null {
  const text = my.secret?.text ?? "";
  const isQuestion = my.secret?.kind === "question";
  const { cardFoot, susFoot, secret, susIsUnaware } = modeInfo(modeId);

  if (my.role === "master") {
    if (!my.impostorIds?.length) return null;
    const names = my.impostorIds.map((id) => nameOf(id)).join(" e ");
    return { lead: `SUS: ${names}`, text: text || "Só você sabe", foot: "Bico calado.", isSus: true, isQuestion };
  }
  if (my.role === "impostor") {
    const foot = text ? susFoot.hinted : (susFoot.blind ?? "");
    return { lead: "Você é o SUS", text: text || "Sem dica", foot, isSus: true, isQuestion };
  }
  if (my.role !== "crew" || !text) return null;
  // "The word is" would be a lie on one of the cards, and nobody knows on whose.
  const lead = isQuestion ? "Sua pergunta" : susIsUnaware ? "Sua palavra" : `${capitalize(secret.the)} é`;
  return { lead, text, foot: cardFoot, isSus: false, isQuestion };
}
