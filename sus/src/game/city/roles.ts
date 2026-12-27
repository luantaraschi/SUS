import type { MyRoundView, PlayerId, RoleId } from "../../../convex/game/types";
import type { SecretCopy } from "../phases/opening/secret";

type Role = "impostor" | "angel" | "detective" | "crew";

/** On the inside a killer is an "impostor", so the whole engine knows who hides. */
export const ROLES: Record<Role, { name: string; many: string; job: string }> = {
  impostor: { name: "Assassino", many: "Assassinos", job: "De noite, marque quem vai sumir." },
  angel: { name: "Anjo", many: "Anjos", job: "De noite, marque quem você protege. Pode ser você." },
  detective: { name: "Detetive", many: "Detetives", job: "De noite, marque quem você investiga." },
  crew: { name: "Cidadão", many: "Cidadãos", job: "De noite, marque quem parece suspeito. Vira boato no jornal." },
};

export const roleOf = (role: RoleId | undefined) => ROLES[role && role in ROLES ? (role as Role) : "crew"];

const and = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);

/** What only this person knows today. Everybody has a line here, so every card has the same shape. */
function newsOf(my: MyRoundView, nameOf: (id: PlayerId) => string, meId: PlayerId | undefined): string {
  const { partnerIds, partnerPicks, findings, lastPickId, pickId } = my.city!;
  switch (my.role) {
    case "impostor": {
      if (partnerIds.length === 0) return "Nesta cidade, é você e mais ninguém.";
      if (pickId && (pickId === meId || partnerIds.includes(pickId))) return "Dentro do time não vale. Troque a casa.";
      const picks = partnerPicks.map(({ voterId, targetId }) => `${nameOf(voterId)} marcou ${nameOf(targetId)}`);
      return picks.length > 0 ? `${and(picks)}.` : `Com você: ${and(partnerIds.map(nameOf))}.`;
    }
    case "angel":
      if (!lastPickId) return "Só não dá para proteger a mesma pessoa duas noites seguidas.";
      if (pickId === lastPickId) return `${nameOf(lastPickId)} de novo não vale. Troque a casa.`;
      return `Sua última escolha: ${nameOf(lastPickId)}. Repetir não vale.`;
    case "detective": {
      if (pickId && pickId === meId) return "Investigar a si não conta nada. Troque a casa.";
      if (findings.length === 0) return "A resposta chega aqui, junto com o jornal.";
      const all = [...findings].reverse().map(({ night, targetId, isKiller }) => `${nameOf(targetId)} ${isKiller ? "É ASSASSINO" : "é inocente"} (noite ${night})`);
      return `${all.join(", ")}.`;
    }
    default:
      return "Sem novidades por aqui. De dia, seu voto decide.";
  }
}

/** The card of the city. Never green, not even for a killer: the light would tell the neighbours. */
export function cityCopy(my: MyRoundView, nameOf: (id: string) => string, meId?: string): SecretCopy | null {
  if (!my.city) return null;
  const { name, job } = roleOf(my.role === "spectator" ? undefined : my.role);
  return {
    lead: my.city.isGhost ? "Você era" : "Seu papel",
    text: name,
    foot: job,
    news: newsOf(my, nameOf, meId as PlayerId | undefined),
    isSus: false,
    isQuestion: false,
  };
}
