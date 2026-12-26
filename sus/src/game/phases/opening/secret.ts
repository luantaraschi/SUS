import type { ModeId, MyRoundView } from "../../../../convex/game/types";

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

  if (my.role === "master") {
    if (!my.impostorIds?.length) return null;
    const names = my.impostorIds.map((id) => nameOf(id)).join(" e ");
    return { lead: `SUS: ${names}`, text: text || "Só você sabe", foot: "Bico calado.", isSus: true, isQuestion };
  }
  if (my.role === "impostor") {
    if (isQuestion) {
      return { lead: "Você é o SUS", text, foot: "A mesa recebeu outra, bem parecida.", isSus: true, isQuestion };
    }
    return text
      ? { lead: "Você é o SUS", text, foot: "Isso é só uma dica. Finja que sabe.", isSus: true, isQuestion }
      : { lead: "Você é o SUS", text: "Sem dica", foot: "Ouça bem e finja que sabe.", isSus: true, isQuestion };
  }
  if (my.role !== "crew" || !text) return null;
  if (!isQuestion) return { lead: "A palavra é", text, foot: "Prove que sabe, sem entregar.", isSus: false, isQuestion };
  return {
    lead: "Sua pergunta",
    text,
    foot: modeId === "master" ? "Nem o SUS sabe que é o SUS." : "Alguém recebeu outra parecida.",
    isSus: false,
    isQuestion,
  };
}
