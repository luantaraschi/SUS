import type { ModeId, RoomSettings } from "../../convex/game/types";
import type { LineId } from "@/director/audio";

export type SettingKey = keyof RoomSettings;

/** Every line of the screens about what is said in turns, so that each mode can call it by its name. */
export type Talk = {
  /** "Quem copiou a pista de alguém?" */
  the: string;
  one: string;
  many: string;
  /** Over the phase, in the bar on top. */
  title: string;
  /** What the turn asks of whoever holds the mic. The same for every role. */
  ask: string;
  placeholder: string;
  /** Over the page with all of them, where a tap runs the highlighter. */
  tap: string;
  /** Nobody comes after this one. */
  last: string;
  /** Nothing was written, so there is nothing to read. */
  outLoud: string;
};

const CLUE: Talk = {
  the: "a pista",
  one: "pista",
  many: "pistas",
  title: "Rodada de pistas",
  ask: "Solte uma pista em voz alta.",
  placeholder: "Quer deixar por escrito?",
  tap: "Toque numa pista para grifar.",
  last: "Última pista antes do debate.",
  outLoud: "As pistas foram ditas em voz alta. Puxa pela memória.",
};

export type ModeInfo = {
  id: ModeId;
  name: string;
  /** One line that makes somebody want to play it. */
  pitch: string;
  art: string;
  /** Which catalogue of packs it draws from. Null when there is nothing to choose. */
  content: "word" | "question" | "drawing" | "pair" | "scale" | "theme" | null;
  /** What takes the place of the pack in the lobby, for a mode without one. */
  playbill?: { title: string; note: string };
  /** Knobs the host may turn, in the order they show up. */
  settings: readonly SettingKey[];
  /** What the table argues over: clues said in turns, written answers, or the paper. */
  evidence: "clues" | "answers" | "drawing";
  /** What the SUS does not know, as the texts call it. */
  secret: { the: string; one: string; many: string; that: string; villain?: string };
  /** What a pack is counted in, when one item holds more than the secret. */
  packUnit?: { one: string; many: string };
  /** No SUS and no points: the worst answer costs a life, and the last one standing wins. */
  isKnockout?: true;
  /** Nights, days and ghosts: `round.city` is there, and "impostor" is a killer. */
  hasCity?: true;
  /** What one round is called, where a round is a whole story. */
  roundName?: { one: string; many: string };
  /** The SUS plays without knowing, so the reveal is news to them too. */
  susIsUnaware?: true;
  /** Announcer lines to swap where the usual recording talks of something this mode does not have. */
  lines?: Partial<Record<LineId, LineId>>;
  /** What each turn is about, where it is not a clue. Read it with `talkOf`. */
  talk?: Talk;
  /** Name of the `turnTime` knob, in modes played one person at a time. */
  turnLabel?: string;
  /** Foot of the card for whoever holds the real secret. */
  cardFoot: string;
  /** Foot of the SUS card, with something written on it and with nothing at all. */
  susFoot: { hinted: string; blind?: string };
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
    secret: { the: "a palavra", one: "palavra", many: "palavras", that: "essa" },
    cardFoot: "Prove que sabe, sem entregar.",
    susFoot: { hinted: "Isso é só uma dica. Finja que sabe.", blind: "Ouça bem e finja que sabe." },
  },
  question: {
    id: "question",
    name: "Pergunta",
    pitch: "Todo mundo responde a mesma pergunta. Quer dizer, quase todo mundo.",
    art: "/art/props/modo-pergunta.webp",
    content: "question",
    settings: ["rounds", "impostors", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "answers",
    secret: { the: "a pergunta", one: "pergunta", many: "perguntas", that: "essa" },
    cardFoot: "Alguém recebeu outra parecida.",
    susFoot: { hinted: "A mesa recebeu outra, bem parecida." },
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
    secret: { the: "a pergunta", one: "pergunta", many: "perguntas", that: "essa" },
    susIsUnaware: true,
    cardFoot: "Nem o SUS sabe que é o SUS.",
    susFoot: { hinted: "A mesa recebeu outra, bem parecida." },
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
    secret: { the: "o tema", one: "tema", many: "temas", that: "esse" },
    lines: { guess: "guessTheme", stolen: "stolenTheme" },
    cardFoot: "Desenhe sem entregar.",
    susFoot: { hinted: "Isso é só uma dica. Risque com convicção.", blind: "Olhe os traços e finja que sabe." },
  },
  sister: {
    id: "sister",
    name: "Irmãs",
    pitch: "Todo mundo recebe a palavra. O SUS recebe a irmã dela e nem desconfia.",
    art: "/art/props/modo-irmas.webp",
    content: "pair",
    settings: ["rounds", "impostors", "lastChance", "laps", "turnTime", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "clues",
    turnLabel: "Cada fala",
    secret: { the: "a palavra", one: "palavra", many: "palavras", that: "essa" },
    packUnit: { one: "par", many: "pares" },
    susIsUnaware: true,
    cardFoot: "Alguém recebeu a irmã dela. Vai que é você.",
    susFoot: { hinted: "A mesa recebeu a irmã desta." },
  },
  scale: {
    id: "scale",
    name: "De 0 a 10",
    pitch: "Todo mundo vê a régua, mas o SUS não sabe o número. Dê um exemplo à altura.",
    art: "/art/props/modo-escala.webp",
    content: "scale",
    settings: ["rounds", "impostors", "hintLevel", "lastChance", "laps", "turnTime", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "clues",
    turnLabel: "Cada fala",
    secret: { the: "o número", one: "número", many: "números", that: "esse" },
    packUnit: { one: "escala", many: "escalas" },
    lines: { guess: "guessNumber", stolen: "stolenNumber" },
    talk: {
      the: "o exemplo",
      one: "exemplo",
      many: "exemplos",
      title: "Exemplos",
      ask: "Dê um exemplo que valha o número.",
      placeholder: "Quer escrever o exemplo?",
      tap: "Toque num exemplo para grifar.",
      last: "Último exemplo antes do debate.",
      outLoud: "Os exemplos foram ditos em voz alta. Puxa pela memória.",
    },
    cardFoot: "Dê exemplos. O número, nunca.",
    susFoot: { hinted: "Está aí dentro. Fale com convicção.", blind: "Ouça os exemplos e faça as contas." },
  },
  letter: {
    id: "letter",
    name: "Lanterna",
    pitch: "Sai uma letra e um tema. A pior resposta da mesa custa uma vida.",
    art: "/art/props/modo-lanterna.webp",
    content: "theme",
    settings: ["lives", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "answers",
    secret: { the: "o tema", one: "tema", many: "temas", that: "esse" },
    isKnockout: true,
    lines: { answering: "spin", voting: "votingWorst", runoff: "runoffWorst" },
    cardFoot: "Escreva algo que dê para defender.",
    susFoot: { hinted: "Escreva algo que dê para defender." },
    revealTeaser: "Guarde os argumentos. Já já começa a briga.",
  },
  city: {
    id: "city",
    name: "Cidade dorme",
    pitch: "De noite alguém some. De dia a mesa decide quem mais vai embora.",
    art: "/art/props/modo-cidade.webp",
    content: null,
    playbill: { title: "De 5 a 12", note: "Bots contam" },
    settings: ["rounds", "discussionTime", "votingTime", "maxPlayers"],
    evidence: "clues",
    secret: { the: "o papel", one: "papel", many: "papéis", that: "esse", villain: "assassino" },
    hasCity: true,
    roundName: { one: "cidade", many: "cidades" },
    cardFoot: "Bico calado até o fim.",
    susFoot: { hinted: "Bico calado até o fim." },
  },
} satisfies Record<ModeId, ModeInfo>;

/** "A palavra", for the start of a sentence. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** False when the server is newer than this page and speaks of a mode it never heard of. */
export const isKnownMode = (id: string) => Object.hasOwn(BY_ID, id);

export const MODES: readonly ModeInfo[] = Object.values(BY_ID);

export const talkOf = (mode: ModeInfo): Talk => mode.talk ?? CLUE;

export function modeInfo(id: ModeId): ModeInfo {
  return BY_ID[id];
}
