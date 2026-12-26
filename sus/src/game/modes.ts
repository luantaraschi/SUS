import type { ModeId, RoomSettings } from "../../convex/game/types";

export type SettingKey = keyof RoomSettings;

export type ModeInfo = {
  id: ModeId;
  name: string;
  /** One line that makes somebody want to play it. */
  pitch: string;
  art: string;
  /** Which catalogue of packs it draws from. */
  content: "word" | "question" | "drawing";
  /** Knobs the host may turn, in the order they show up. */
  settings: readonly SettingKey[];
  /** What the table argues over: clues said in turns, written answers, or the paper. */
  evidence: "clues" | "answers" | "drawing";
  /** Name of the `turnTime` knob, in modes played one person at a time. */
  turnLabel?: string;
  /** Foot of the card for whoever holds the real secret. */
  cardFoot: string;
  /** Shown before the answers are read out, by modes that have that phase. */
  revealTeaser?: string;
};

/**
 * Everything the screens need to know about a mode. A new one is an entry here,
 * next to its rules in convex/game/modes. The `satisfies` fails when it is
 * missing. No screen should compare mode ids: add a field instead.
 */
const BY_ID = {
  word: {
    id: "word",
    name: "Palavra",
    pitch: "Todo mundo recebe a palavra. O SUS recebe só a cara de pau.",
    art: "/art/props/modo-palavra.webp",
    content: "word",
    settings: ["rounds", "impostors", "hintLevel", "lastChance", "laps", "turnTime", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "clues",
    turnLabel: "Cada fala",
    cardFoot: "Prove que sabe, sem entregar.",
  },
  question: {
    id: "question",
    name: "Pergunta",
    pitch: "Todo mundo responde a mesma pergunta. Quer dizer, quase todo mundo.",
    art: "/art/props/modo-pergunta.webp",
    content: "question",
    settings: ["rounds", "impostors", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "answers",
    cardFoot: "Alguém recebeu outra parecida.",
    revealTeaser: "A pergunta de verdade só aparece no debate. Por enquanto, desconfie.",
  },
  master: {
    id: "master",
    name: "Mestre",
    pitch: "Alguém da mesa escreve as perguntas. Nem o SUS sabe que é o SUS.",
    art: "/art/props/modo-mestre.webp",
    content: "question",
    settings: ["masterId", "rounds", "impostors", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "answers",
    cardFoot: "Nem o SUS sabe que é o SUS.",
    revealTeaser: "Alguém respondeu outra pergunta e nem desconfia. Você desconfia?",
  },
  draw: {
    id: "draw",
    name: "Desenho",
    pitch: "Um desenho só, um traço de cada um. O SUS nem sabe o que está desenhando.",
    art: "/art/props/modo-desenho.webp",
    content: "drawing",
    settings: ["rounds", "impostors", "hintLevel", "lastChance", "drawLaps", "turnTime", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "drawing",
    turnLabel: "Cada traço",
    cardFoot: "Desenhe sem entregar.",
  },
} satisfies Record<ModeId, ModeInfo>;

export const MODES: readonly ModeInfo[] = Object.values(BY_ID);

export function modeInfo(id: ModeId): ModeInfo {
  return BY_ID[id];
}
