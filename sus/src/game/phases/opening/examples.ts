/**
 * What a turn sounds like on a ruler from 0 to 10, for whoever has to go first.
 * It hangs where the examples will, until somebody has spoken, and is never
 * about the scale being played: the topics are written as in the catalogue.
 */
const EXAMPLE_TURNS: { topic: string; scale: string; line: string }[] = [
  { topic: "Comida", scale: "de horrível a perfeita", line: "Miojo cru é um 2" },
  { topic: "Superpoder", scale: "de inútil a supremo", line: "Achar tampa de caneta é um 1" },
  { topic: "Animal", scale: "de fofo a assustador", line: "Ganso bravo é um 9" },
  { topic: "Cheiro", scale: "de nojento a delicioso", line: "Café passado na hora é um 8" },
];

/** The same one for the whole table: a tip on one phone only would look like a secret. */
export function exampleTurn(roundNumber: number, topic: string) {
  const others = EXAMPLE_TURNS.filter((example) => example.topic !== topic);
  return others[roundNumber % others.length];
}

/**
 * Pairs that teach the trick: one answer has to fit both questions, so the SUS
 * sounds normal until somebody starts to wonder.
 */
export const EXAMPLE_PAIRS: { main: string; impostor: string; why: string }[] = [
  {
    main: "Quantas vezes por semana você pede comida?",
    impostor: "Quantas vezes por semana você toma banho?",
    why: "As duas pedem um número. Quem responder 2 vai ter que se explicar.",
  },
  {
    main: "O que você levaria para uma ilha deserta?",
    impostor: "O que você salvaria de um incêndio?",
    why: "Celular, foto, o cachorro: cabe tudo nas duas.",
  },
  {
    main: "Qual é o melhor lugar para chorar escondido?",
    impostor: "Qual é o melhor lugar para tirar um cochilo?",
    why: "Banheiro e carro passam. Praia já levanta a sobrancelha.",
  },
  {
    main: "Que comida você comeria todo dia sem enjoar?",
    impostor: "Que comida lembra a casa da sua avó?",
    why: "A mesma lista de pratos, com motivos diferentes.",
  },
  {
    main: "Com quantos anos alguém vira adulto de verdade?",
    impostor: "Qual é a idade ideal para casar?",
    why: "Todo mundo chuta perto dos trinta, e ninguém percebe.",
  },
];
