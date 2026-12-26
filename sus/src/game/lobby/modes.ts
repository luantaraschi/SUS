import type { ModeId, RoomSettings } from "../../../convex/game/types";

export type SettingKey = keyof RoomSettings;

export type LobbyMode = {
  id: ModeId;
  name: string;
  /** One line that makes somebody want to play it. */
  pitch: string;
  art: string;
  /** Which catalogue of packs it draws from. */
  content: "word" | "question";
  /** Knobs the host may turn, in the order they show up. */
  settings: readonly SettingKey[];
};

/**
 * What the lobby shows for each mode. A new mode is one entry here, next to its
 * rules in convex/game/modes. The `satisfies` fails when one is missing.
 */
const BY_ID = {
  word: {
    id: "word",
    name: "Palavra",
    pitch: "Todo mundo recebe a palavra. O SUS recebe só a cara de pau.",
    art: "/art/props/modo-palavra.webp",
    content: "word",
    settings: ["rounds", "impostors", "hintLevel", "lastChance", "laps", "turnTime", "discussionTime", "votingTime", "maxPlayers"],
  },
  question: {
    id: "question",
    name: "Pergunta",
    pitch: "Todo mundo responde a mesma pergunta. Quer dizer, quase todo mundo.",
    art: "/art/props/modo-pergunta.webp",
    content: "question",
    settings: ["rounds", "impostors", "discussionTime", "votingTime", "maxPlayers"],
  },
  master: {
    id: "master",
    name: "Mestre",
    pitch: "Alguém da mesa escreve as perguntas. Nem o SUS sabe que é o SUS.",
    art: "/art/props/modo-mestre.webp",
    content: "question",
    settings: ["masterId", "rounds", "impostors", "discussionTime", "votingTime", "maxPlayers"],
  },
} satisfies Record<ModeId, LobbyMode>;

export const LOBBY_MODES: readonly LobbyMode[] = Object.values(BY_ID);

export function lobbyMode(id: ModeId): LobbyMode {
  return BY_ID[id];
}
