import type { LifeLoss, PlayerId, ResultView } from "../../../../convex/game/types";
import { listNames } from "./people";

/** `left` is null once the person is gone from the room: how many they had is not known any more. */
export type Loser = LifeLoss & { left: number | null; popAt: number };

/** A new line in the note is where it may break, if it has to. */
export function headlines(input: {
  result: ResultView;
  only: Loser | null;
  nameFor: (id: PlayerId) => string;
  fallen: string[];
  /** Lost a life and is not in the room any more. */
  gone: string[];
  standing: number;
  wroteNothing: boolean;
}): { title: string; note: string } {
  const { result, only, nameFor, fallen, gone, standing, wroteNothing } = input;
  if (result.outcome === "void") return { title: "Rodada anulada", note: "Essa não valeu.\nNinguém perde vida." };
  const isAlone = standing === 1;
  if (result.losses.length === 0) {
    const note = isAlone
      ? "E no palco só sobrou uma luz."
      : result.isLastRound
        ? "Três rodadas sem ninguém perder vida.\nO show acaba aqui."
        : null;
    if (result.hasFled) return { title: "Fugiu da raia!", note: note ?? "Quem ia perder a vida saiu da mesa.\nNinguém mais paga por isso." };
    // The last ones never go down together, so the vote took nobody.
    if (result.accusedId) return { title: "Ninguém apagou!", note: note ?? "Quem ia ficar de pé saiu da mesa.\nDesta vez ninguém cai." };
    if (wroteNothing) return { title: "Deu branco geral!", note: note ?? "Ninguém escreveu, ninguém perde vida." };
    return { title: "Ninguém apagou!", note: note ?? "Sem votos, sem pior.\nTodo mundo segue como estava." };
  }
  if (only) {
    const why = { vote: "Deu o pior da rodada", lot: "Empatou até o fim, e a sorte escolheu", blank: "Deu branco na hora de escrever" }[only.reason];
    const name = nameFor(only.playerId);
    return only.left === 0
      ? { title: `${name} foi pro júri!`, note: `${why}.\n${isAlone ? "No palco só sobrou uma luz." : "Era a última lâmpada."}` }
      : { title: `${name} perdeu uma vida`, note: `${why}.\n${only.left === null ? "E saiu da mesa" : only.left === 1 ? "Só resta uma lâmpada" : `Ainda restam ${only.left}`}.` };
  }
  return {
    title: `${result.losses.length} vidas a menos`,
    note: isAlone
      ? "E no palco só sobrou uma luz."
      : fallen.length > 3
        ? `${fallen.length} foram pro júri de uma vez só.`
        : fallen.length > 0
          ? `${listNames(fallen).replace(/^você/, "Você")} ${fallen.length > 1 ? "foram" : "foi"} pro júri.`
          : gone.length > 3
            ? `${gone.length} pessoas saíram da mesa.`
            : gone.length > 0
              ? `${listNames(gone)} ${gone.length > 1 ? "saíram" : "saiu"} da mesa.`
              : "Ninguém saiu do palco ainda.",
  };
}
