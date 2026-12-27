/**
 * Four browsers play a whole match against the running app and backend.
 *
 *   npx convex dev      (terminal 1)
 *   npm run dev         (terminal 2)
 *   npm run e2e -- word 1        mode (word, question, master, draw, sister, scale, letter, city, double, three), rounds
 *
 * Besides reaching the podium, it reads what the server sends to the impostor's
 * browser: the secret must never be there before the reveal. In the sister and
 * double modes nothing there may say who they are either, and the crew must not see
 * the other word. In the double mode a question with the name on the card is refused.
 * In the scale mode the secret is a digit, so it looks at which field carries it.
 * The letter mode has no impostor and no number of rounds: with one life each, it
 * plays a duel, a blank sheet and two jurors, and checks that no answer is sent
 * to anybody before the table reads them all.
 * The city needs more people, so two bots join. What happens there is in city.mjs.
 * In three, two, one there is an order per gesture, and each one may only reach the
 * impostor once its countdown is over.
 * Uses the installed Chrome. BASE_URL and SHOTS (a folder) are optional.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { actInCity, checkCity } from "./city.mjs";

const [mode = "word", rounds = "1"] = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
const NAMES = ["Ana", "Bia", "Caio", "Duda"];
const MODE_LABEL = { word: "Palavra", question: "Pergunta", master: "Mestre", draw: "Desenho", sister: "Irmãs", scale: "De 0 a 10", letter: "Lanterna", city: "Cidade dorme", double: "Sósia", three: "Três, dois, um!" }[mode];
/** In these the impostor must not know what the rest of the table was given. */
const HAS_SECRET = mode === "word" || mode === "draw" || mode === "sister" || mode === "double";
/** No card says who the impostor is: everybody reads a word, and one of them differs. */
const IS_UNAWARE = mode === "sister" || mode === "double";
/** The table writes the questions and everybody answers them. */
const ASKS = mode === "double";
/** One question typed by hand; the others come from the ready ones. */
const QUESTION = "O que não pode faltar na mochila";
const REFUSAL = "Não vale escrever o nome do seu cartão.";
/** The secret is a number, given on its own to the crew and as a stretch to the impostor. */
const IS_NUMBER = mode === "scale";
/** Rounds cost lives, and it lasts until one person has any left. */
const IS_KNOCKOUT = mode === "letter";
/** One round is a whole city, with as many nights as it takes. */
const IS_CITY = mode === "city";
/** Several secrets a round, each read out to the whole table after its countdown. */
const HAS_ORDERS = mode === "three";
/** COUNT.reveal in convex/game/orders.ts, in ms. */
const ORDER_REVEAL = 10_200;
/** The crew votes for the impostor, so that the last chance is always played. */
const CATCHES = IS_UNAWARE || IS_NUMBER;
/** Fits any word, so the server never turns it down. In the scale mode it is an example. */
const CLUE = IS_NUMBER ? "Pastel de feira" : "Isso tem história";
/** Leaves the results: to the next round, or to the podium after the last one. */
const ONWARD = /^Bora pr/;
const DEADLINE = Date.now() + (60 + (IS_CITY ? 600 : IS_KNOCKOUT ? 420 : Number(rounds) * (ASKS ? 170 : HAS_ORDERS ? 160 : 110))) * 1000;

const problems = [];
const log = (...args) => console.log(`[${mode}]`, ...args);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function openPlayer(name, index) {
  const context = await browser.newContext({
    viewport: index === 0 ? { width: 1280, height: 800 } : { width: 390, height: 844 },
    hasTouch: index !== 0,
  });
  const page = await context.newPage();
  const player = { name, page, frames: [], arrivals: [], secret: null, isImpostor: false, acted: new Set(), picks: new Map() };
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    // The one refusal this script asks for. In production the console does not say why: only the screen does.
    if (player.isTestingRefusal && message.text().includes("game/match:ask")) return;
    if (message.type() === "error") problems.push(`${name} console: ${message.text().slice(0, 240)}`);
  });
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => {
    player.frames.push(String(payload));
    player.arrivals.push(Date.now());
  }));
  return player;
}

const tap = async (page, name, timeout = 400) => {
  const button = page.getByRole("button", { name }).first();
  try {
    await button.click({ timeout });
    return true;
  } catch {
    return false;
  }
};

const phaseOf = (page) =>
  page
    .locator("p.sr-only[aria-live=polite]")
    .filter({ hasText: /^Rodada \d/ })
    .first()
    .textContent({ timeout: 300 })
    .catch(() => null);

/** Whatever this browser was sent, in order. */
const valuesOf = (player) =>
  player.frames.flatMap((frame) => (frame.startsWith("{") ? (JSON.parse(frame).modifications ?? []) : []).map(({ value }) => value));

/** Every state of the match during a round. The podium has none. */
const viewsOf = (player) => valuesOf(player).filter((value) => value?.round && value.my);

let everybody = [];
const shot = async (player, label) => {
  if (SHOTS) await player.page.screenshot({ path: `${SHOTS}/${mode}-${label}-${player.name}.png` });
};

/** One stroke across the sheet, a different one for each person and lap. */
async function drawTurn(player) {
  const { page } = player;
  const sheet = page.getByRole("application", { name: /^Folha de desenho/ });
  if (!(await sheet.count())) return;
  if (await page.getByRole("button", { name: "Pronto!" }).isDisabled({ timeout: 300 })) {
    // The sheet ignores touches while it is still arriving.
    await page.waitForTimeout(800);
    const box = await sheet.boundingBox({ timeout: 500 }).catch(() => null);
    // The host opened the ballot in the meantime.
    if (!box) return;
    const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
    const row = 0.2 + NAMES.indexOf(player.name) * 0.18;
    await page.mouse.move(...at(0.2, row));
    await page.mouse.down();
    for (let step = 1; step <= 20; step++) {
      await page.mouse.move(...at(0.2 + step * 0.03, row + Math.sin(step / 2) * 0.06));
      await page.waitForTimeout(20);
    }
    if (!player.drew) await Promise.all(["Ana", "Bia"].map((name) => shot(everybody.find((one) => one.name === name), `traço-de-${player.name}`)));
    await page.mouse.up();
  }
  if (await tap(page, "Pronto!", 1500)) player.drew = true;
}

/** Points at a neighbour of the number, waits for the table to see it, then takes the right one. */
async function pickNumber(player) {
  const { page } = player;
  const crew = everybody.find((one) => !one.isImpostor);
  const right = Number(crew.word);
  const wrong = right ? right - 1 : 1;
  const step = (number) => page.locator("main").getByRole("radio", { name: new RegExp(`^${number}\\b`) });
  await step(wrong).click({ timeout: 1500 });
  const sawIt = () => viewsOf(crew).some(({ round }) => round.guess?.draft === String(wrong));
  for (let tries = 0; tries < 20 && !sawIt(); tries++) await page.waitForTimeout(100);
  if (!sawIt()) problems.push("the table never saw what the impostor was picking");
  await shot(player, "escolhendo");
  await shot(crew, "assistindo");
  await step(right).click({ timeout: 1500 });
  player.picked = await tap(page, /^É esse!$/, 1500);
}

const isKnockoutBlank = (name, number) => name === "Caio" && number === 2;

/** Something no other person writes, with the letter of the round. Bia gets the letter wrong first. */
async function writePick(player) {
  const { page, name } = player;
  const { round, my } = viewsOf(player).at(-1);
  if (!round.gate.eligibleIds.includes(viewsOf(player).at(-1).me.id) || my.answer !== null) return;
  if (isKnockoutBlank(name, round.number)) return;
  const { letter } = round.prompt;
  const box = page.locator("main").getByRole("textbox");
  if (!(await box.count())) return;
  if (name === "Bia" && !player.wasWrong) {
    await box.fill(`${letter === "Z" ? "A" : "Z"}ebra errada`, { timeout: 500 });
    await box.press("Enter");
    await page.waitForTimeout(700);
    await shot(player, "letra-errada");
    player.wasWrong = true;
    if (player.frames.some((frame) => frame.includes("ebra errada"))) problems.push("an answer with another letter was accepted");
  }
  const text = `${letter}abada da ${name} ${round.phaseSeq}`;
  await box.fill(text, { timeout: 500 });
  await box.press("Enter");
  player.picks.set(round.phaseSeq, text);
}

/** Round one ties Ana and Bia, and Bia falls in the duel. In round two it is Duda, with Caio out for a blank sheet. */
function worstFor(name, phase, number) {
  if (number > 1) return name === "Duda" ? "Ana" : "Duda";
  if (phase === "runoff") return name === "Bia" ? "Ana" : "Bia";
  return name === "Ana" || name === "Duda" ? "Bia" : "Ana";
}

/** Whoever asks types the first question, after trying one that names the card, and taps a ready one from then on. */
async function askTable(player) {
  const { page } = player;
  const box = page.getByPlaceholder(/^Vale tudo/);
  if (!(await box.count())) return;
  const turns = viewsOf(player).at(-1).round.quiz.turns.length;
  const key = `question ${turns}`;
  if (player.acted.has(key)) return;
  player.acted.add(key);
  // The desk ignores a tap that was meant for the screen before it.
  await page.waitForTimeout(900);
  await shot(player, `perguntando-${turns}`);
  await shot(everybody.find((one) => one !== player), `esperando-${turns}`);
  if (turns > 1) {
    const ready = page.getByRole("region", { name: "Perguntas prontas" }).getByRole("listitem");
    const first = await ready.first().innerText();
    await tap(page, "Trocar", 1500);
    for (let tries = 0; tries < 30 && (await ready.first().innerText()) === first; tries++) await page.waitForTimeout(100);
    if ((await ready.first().innerText()) === first) problems.push("the ready questions were not swapped");
    await page.waitForTimeout(500);
    return void (await ready.first().getByRole("button").click({ timeout: 1500 }));
  }
  const word = viewsOf(player).at(-1).my.secret.text;
  player.isTestingRefusal = true;
  await box.fill(`Quem é ${word}?`);
  await tap(page, /^Perguntar$/, 1500);
  const wasTold = await page.getByText(REFUSAL).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  if (viewsOf(player).at(-1).round.phase !== "asking") problems.push("a question with the name on the card went through");
  if (!wasTold) problems.push("nobody was told why the question with the name was refused");
  player.isTestingRefusal = false;
  await box.fill(QUESTION);
  await tap(page, /^Perguntar$/, 1500);
}

/** Everything a person could do right now, once per phase and round. */
async function act(player) {
  const { page, acted } = player;
  const phase = await phaseOf(page);
  if (!phase) return;
  if (!acted.has(phase)) {
    acted.add(phase);
    if (player.name === "Ana" || player.name === "Bia") await shot(player, phase.replace(/[^\p{L}\d]+/gu, "-"));
    if (player.name === "Ana") log(phase);
  }

  if (/envelope/i.test(phase) && !player.secret) {
    // On a busy machine a tap may give up waiting and still have gone through.
    if ((await tap(page, "abra com um toque")) || (await page.getByRole("button", { name: "Já decorei" }).count())) {
      await page.waitForTimeout(700);
      player.card = await page.locator("main").innerText();
      await shot(player, "envelope-aberto");
      await tap(page, "Fechar");
      player.secret = true;
    }
  }
  await tap(page, "Já decorei", 150);
  if (IS_CITY) {
    await actInCity(player, { everybody, tap, shot, problems });
    if (!/resultado/i.test(phase)) return;
  }
  if (HAS_ORDERS && /ordem/i.test(phase)) {
    // The first order was opened above. The others are read just as slowly by everybody.
    if (!player.card && (await tap(page, "abra com um toque"))) {
      await page.waitForTimeout(700);
      player.card = await page.locator("main").innerText();
      await shot(player, "envelope-aberto");
      await tap(page, "Fechar");
    }
    await tap(page, "Pronto", 150);
  }
  if (HAS_ORDERS && /três, dois/i.test(phase)) {
    const told = page.getByText("A ordem era", { exact: true });
    if (!player.sawOrder && (await told.count())) {
      player.sawOrder = true;
      await shot(player, "ordem-revelada");
    }
    if (await tap(page, /^(Próximo gesto|Bora debater)$/, 150)) player.movedOn = true;
  }

  if (/pistas|exemplos/i.test(phase)) {
    // One person writes it down, the others only say it.
    const box = page.getByPlaceholder(/^Quer (deixar por escrito|escrever o exemplo)\?$/);
    if (player.name === "Bia" && (await box.count()) && !(await box.inputValue({ timeout: 200 }))) await box.fill(CLUE, { timeout: 400 });
    await tap(page, "Falei!", 150);
  }
  if (/cilada/i.test(phase)) {
    const boxes = page.locator("main textarea");
    if ((await boxes.count()) >= 2 && !(await boxes.first().inputValue())) {
      await boxes.nth(0).fill("Quantas horas você dorme por noite?");
      await boxes.nth(1).fill("Quantas horas você passa no celular por dia?");
      await tap(page, "Entregar");
    }
  }
  if (IS_KNOCKOUT && /^(answering|duel)$/.test(viewsOf(player).at(-1)?.round.phase)) await writePick(player);
  else if (/^Rodada \d+\. Responda/.test(phase)) {
    const box = page.getByPlaceholder("Escreva sua resposta");
    if ((await box.count()) && !(await box.inputValue().catch(() => "x"))) {
      await box.fill(`Umas ${NAMES.indexOf(player.name) + 5}`);
      await tap(page, "Entregar");
    }
  }
  if (ASKS && /Pergunta \d+\/\d+/.test(phase)) {
    await askTable(player);
    const box = page.getByPlaceholder("Escreva sua resposta");
    if ((await box.count()) && (await box.isEditable({ timeout: 200 }).catch(() => false)) && !(await box.inputValue({ timeout: 200 }).catch(() => "x"))) {
      const { turns } = viewsOf(player).at(-1).round.quiz;
      await box.fill(`Resposta ${turns.length} de ${player.name}`, { timeout: 400 });
      await tap(page, "Entregar", 1000);
    }
  }
  if (/um traço cada/i.test(phase)) await drawTurn(player);
  // While drawing, the button only shows up once the agreed laps are done.
  if (/debate|um traço cada/i.test(phase) && player.name === "Ana") {
    // The check may still be on its way in when the first try gives up.
    if (!(await tap(page, "Abrir a urna", 100)) && (await tap(page, "Abrir votação", 200))) await tap(page, "Abrir a urna", 800);
  }
  if (/votação|desempate/i.test(phase)) {
    const choice = page.getByRole("radio", { name: /^Votar em/ }).or(page.getByRole("button", { name: /^Votar em .*\./ }));
    // Nobody at the table would know, but catching them is how the last chance gets checked.
    const odd = CATCHES && !player.isImpostor && everybody.find((one) => one.isImpostor);
    const { round } = viewsOf(player).at(-1);
    const target = IS_KNOCKOUT ? new RegExp(`^Votar em ${worstFor(player.name, round.phase, round.number)}`) : odd ? new RegExp(`^Votar em ${odd.name}`) : player.name === "Ana" ? /^Votar em Bia/ : /^Votar em (Ana|Caio|Duda)/;
    if (!(await page.getByText("Tá na urna", { exact: false }).count())) {
      await choice.filter({ hasNotText: "zzz" }).and(page.getByLabel(target)).first().click({ timeout: 400 }).catch(() => undefined);
      await tap(page, /^Votar em [^.]+$/);
    }
  }
  if (/última chance/i.test(phase) && IS_NUMBER) {
    if (player.isImpostor && !player.picked) await pickNumber(player);
  } else if (/última chance/i.test(phase)) {
    const box = page.locator("main input");
    if (await box.count()) {
      await box.first().fill("jabuticaba").catch(() => undefined);
      await tap(page, /^É ess[ae]!$/);
    }
  }
  if (/resultado/i.test(phase)) {
    // The button only comes up with the answer, so this is the moment to look at it.
    const isUp = () => page.getByRole("button", { name: ONWARD }).click({ trial: true, timeout: 200 }).then(() => true, () => false);
    if (SHOTS && !player.sawAnswer && (await isUp())) {
      player.sawAnswer = true;
      await page.waitForTimeout(1200);
      await shot(player, "resposta");
    }
    await tap(page, ONWARD, 150);
  }
}

/** Everything up to the frame that opens the results, where the secret becomes public. */
function framesBeforeResults({ frames }) {
  const reveal = frames.findIndex((frame) => frame.includes('"phase":"results"'));
  return frames.slice(0, reveal < 0 ? undefined : reveal);
}
const beforeResults = (player) => framesBeforeResults(player).join("");

function checkSecrets(players) {
  const crew = players.filter((player) => player.card && !player.isImpostor);
  const impostor = players.find((player) => player.isImpostor);
  if (!HAS_SECRET) return;
  if (!impostor || !crew.length) return problems.push("could not tell the impostor from the crew");
  const before = beforeResults(impostor);
  const received = crew[0].frames.join("");
  // The secret is the line every crew envelope shares and the impostor's lacks.
  const lines = crew.map((player) => new Set(player.card.split("\n").map((line) => line.trim())));
  const foreign = new Set(impostor.card.split("\n").map((line) => line.trim()));
  const shared = [...lines[0]].filter((line) => line && lines.every((set) => set.has(line)) && !foreign.has(line));
  const leaked = shared.filter((line) => before.includes(`"${line}"`));
  log("crew only:", shared, "| leaked to the impostor:", leaked);
  if (!shared.length) problems.push("could not find the secret in the envelopes");
  if (!shared.some((line) => received.includes(`"${line}"`))) problems.push("sanity: the crew never received the secret either");
  if (leaked.length) problems.push(`SECRET LEAKED: ${leaked}`);
}

/** Where nobody knows who they are: the word on the card is the only thing that may differ. */
function checkUnaware(players) {
  const impostor = players.find((player) => player.isImpostor);
  if (!impostor) return;
  const crew = players.filter((player) => player !== impostor);
  for (const player of players) if (/\bSUS\b/.test(player.card)) problems.push(`${player.name}'s card gives the role away`);

  const [table, sister] = [crew[0].word, impostor.word];
  for (const player of players) {
    const foreign = player === impostor ? table : sister;
    if (beforeResults(player).includes(`"${foreign}"`)) problems.push(`SECRET LEAKED: ${player.name} received ${foreign}`);
  }

  // Up to the moment the table finds out, which is in the middle of the verdict.
  const shapes = (player) => {
    const views = viewsOf(player);
    const reveal = views.findIndex(({ round }) => round.verdict?.isRevealed || /^(guess|results)$/.test(round.phase));
    const before = reveal < 0 ? views : views.slice(0, reveal);
    return new Set(
      before.map(({ my, round }) =>
        JSON.stringify([round.phase, my.role, my.secret?.kind ?? null, my.impostorIds, Object.keys(my).sort(), Object.keys(round).sort()]),
      ),
    );
  };
  const mine = shapes(impostor);
  const theirs = new Set(crew.flatMap((player) => [...shapes(player)]));
  const telling = [...mine].filter((shape) => !theirs.has(shape));
  log("table:", table, "| sister:", sister, "| shapes before the reveal:", mine.size, "| only the impostor's:", telling.length);
  if (!mine.size) problems.push("the impostor never received the match");
  if (telling.length) problems.push(`the impostor could tell from: ${telling[0]}`);
  if (!viewsOf(impostor).some(({ round }) => round.phase === "guess")) problems.push("the last chance never came");
}

/** Every question asked by somebody else, and every answer in front of everybody. */
function checkQuiz(players) {
  for (const player of players) {
    const { quiz } = viewsOf(player).at(-1).round;
    const turns = quiz?.turns ?? [];
    if (turns.length !== quiz?.total) problems.push(`${player.name} saw ${turns.length} questions out of ${quiz?.total}`);
    if (new Set(turns.map(({ askerId }) => askerId)).size !== turns.length) problems.push("somebody asked twice before everybody had asked");
    if (turns[0]?.text !== `${QUESTION}?`) problems.push(`the typed question came out as "${turns[0]?.text}"`);
    turns.forEach(({ number, answers }) => {
      const missing = NAMES.filter((name) => !answers.some(({ text }) => text === `Resposta ${number} de ${name}`));
      if (missing.length) problems.push(`${player.name} never read the answer to question ${number} by ${missing.join(", ")}`);
    });
  }
  log("questions:", viewsOf(players[0]).at(-1).round.quiz?.turns.map(({ text }) => text));
}

/** What counts, times or places something ("result" is the server clock). A number anywhere else may be the secret. */
const COUNTERS = new RegExp(
  `^(${[
    "result",
    "room\\.(settings\\.\\w+|impostorCap|roundNumber|pack\\.count|notice\\.(id|at))",
    "(me|players)\\.(score|wins|joinedAt)",
    "round\\.(number|phaseSeq|phaseStartedAt|phaseEndsAt|impostorCount|gate\\.doneCount|callVote\\.needed|clues\\.lap)",
    "round\\.(speaking|verdict\\.timeline)\\.\\w+",
  ].join("|")})$`,
);
/** Where a digit is public, or belongs there: the card itself, what the impostor picks, names of packs and scales, "Falta 1 pessoa". */
const MAY_HOLD = /^(my\.secret\.text|round\.guess\.draft|round\.category|round\.scale\.(topic|low|high)|room\.(pack\.title|readiness\.reason))$/;

/** Every value inside, with the way to it: ["round.clues.text", "Pastel de feira"]. */
function* leaves(value, path = []) {
  if (value === null || typeof value !== "object") yield [path.join("."), value];
  else for (const [key, inner] of Object.entries(value)) yield* leaves(inner, Array.isArray(value) ? path : [...path, key]);
}

/** A digit is everywhere, so this looks at the fields: which one carries the number, and whose card says what. */
function checkNumber(players) {
  const impostor = players.find((player) => player.isImpostor);
  if (!impostor) return problems.push("could not tell the impostor from the crew");
  const crew = players.filter((player) => player !== impostor);
  const number = crew[0].word;
  const hint = impostor.word;
  const [, from, to] = /^Entre (\d+) e (\d+)$/.exec(hint ?? "") ?? [];
  if (!/^(\d|10)$/.test(number ?? "")) return problems.push(`sanity: the card of the crew is not a number: ${number}`);
  if (Number(to) - Number(from) !== 4 || Number(number) < Number(from) || Number(number) > Number(to)) problems.push(`odd hint for ${number}: ${hint}`);

  const said = new RegExp(`\\b${number}\\b`);
  let read = 0;
  for (const player of players) {
    const card = player === impostor ? `hint ${hint}` : `word ${number}`;
    const report = (what) => problems.push(`SECRET LEAKED: ${player.name}${player === impostor ? ", the impostor," : ""} received ${what}`);
    const messages = framesBeforeResults(player).filter((frame) => frame.startsWith("{")).map((frame) => JSON.parse(frame));
    for (const { modifications = [], result, logLines } of messages) {
      for (const sent of [{ result, logLines }, ...modifications.map(({ value }) => value)]) {
        const secret = sent?.my?.secret;
        if (secret && `${secret.kind} ${secret.text}` !== card) report(`the card "${secret.kind} ${secret.text}"`);
        if (sent?.round?.result) report("the result");
        for (const [path, value] of leaves(sent)) {
          read += 1;
          if (typeof value === "number" && !COUNTERS.test(path)) report(`a number in ${path}, which is not a known counter`);
          if (typeof value === "string" && !MAY_HOLD.test(path) && (said.test(value) || value.includes(hint))) report(`"${value}" in ${path}`);
        }
      }
    }
    if (!viewsOf(player).some(({ my }) => my.secret)) problems.push(`sanity: ${player.name} never received a card`);
    const { result } = viewsOf(player).at(-1).round;
    if (result?.word !== number || result.hint !== hint) problems.push(`${player.name}'s results do not tell the number and the hint`);
    if (result?.outcome !== "stolen" || result.guess?.text !== number) problems.push(`the number picked in the last chance did not count: ${JSON.stringify(result?.guess)}`);
  }
  log("number:", number, "| hint:", hint, "| values read before the results:", read);
  if (!impostor.picked) problems.push("the last chance was not played through the number picker");
}

/** Nobody reads an answer before everybody does, and the lives come out as they were played. */
function checkKnockout(players) {
  for (const reader of players) {
    let phaseSeq = 0;
    for (const { round } of viewsOf(reader)) {
      phaseSeq = round.phaseSeq;
      if (round.phase !== "answering" && round.phase !== "duel") continue;
      const sent = JSON.stringify(round);
      for (const writer of players) {
        const text = writer.picks.get(phaseSeq);
        if (writer !== reader && text && sent.includes(text)) problems.push(`ANSWER LEAKED: ${reader.name} read "${text}" too early`);
      }
    }
  }
  const views = viewsOf(players[0]);
  const { match, players: people } = valuesOf(players[0]).filter((value) => value?.match).at(-1);
  const ranking = (match.ranking ?? []).map(({ playerId, place, score, outAt }) => [people.find(({ id }) => id === playerId)?.name, place, score, outAt ?? null]);
  log("ranking:", JSON.stringify(ranking));
  const expected = [["Ana", 1, 1, null], ["Caio", 2, 0, 2], ["Duda", 2, 0, 2], ["Bia", 4, 0, 1]];
  if (JSON.stringify([...ranking].sort()) !== JSON.stringify([...expected].sort())) problems.push(`odd ranking: ${JSON.stringify(ranking)}`);
  if (!views.some(({ round }) => round.phase === "runoff" && round.duel?.number === 1)) problems.push("the duel never came to a vote");
  const bia = viewsOf(players[1]);
  if (!bia.some(({ my, round }) => my.role === "juror" && round.phase === "voting" && round.number === 2 && my.voteTargetId)) problems.push("the juror never voted");
}

/** Nobody without the order may receive it before its countdown ends, and then everybody must. */
function checkOrders(players) {
  const impostor = players.find((player) => player.isImpostor);
  if (!impostor) return problems.push("could not tell the impostor from the crew");
  const crew = players.filter((player) => player !== impostor);
  const told = viewsOf(crew[0]).findLast(({ round }) => round.orders)?.round.orders.told ?? [];
  if (told.length < 2) return problems.push(`sanity: only ${told.length} orders were played`);

  const waits = [];
  for (const [index, { text }] of told.entries()) {
    for (const player of crew) if (!viewsOf(player).some(({ my }) => my.secret?.text === text)) problems.push(`sanity: ${player.name} never got the order "${text}"`);
    const at = impostor.frames.findIndex((frame) => frame.includes(text));
    if (at < 0) problems.push(`the impostor was never told "${text}"`);
    // Same machine, same clock: the frame itself cannot have come before the end of the count.
    const count = viewsOf(impostor).find(({ round }) => round.phase === "count" && round.orders.index === index + 1);
    const wait = impostor.arrivals[at] - (count?.round.phaseStartedAt ?? Infinity);
    waits.push(wait);
    if (!(wait >= ORDER_REVEAL)) problems.push(`SECRET LEAKED: the impostor received "${text}" ${wait} ms into the count`);
  }
  for (const { my, round } of viewsOf(impostor)) {
    const { index, told: known } = round.orders ?? { index: 0, told: [] };
    if (known.length > index) problems.push("an order was read out before its turn");
    if (my.secret && told.some(({ text }) => text === my.secret.text)) problems.push("SECRET LEAKED: the impostor's envelope carries the order");
  }
  log("orders:", told.map(({ text }) => text), "| reached the impostor, ms into the count:", waits);
}
try {
  const players = await Promise.all(NAMES.map(openPlayer));
  const [host, ...guests] = players;
  everybody = players;

  await host.page.goto(BASE);
  await host.page.getByPlaceholder("Seu nome").fill(host.name);
  await host.page.getByRole("button", { name: "Criar sala" }).click();
  await host.page.waitForURL(/\/room\/[A-Z]{4}/, { timeout: 20_000 });
  const code = host.page.url().match(/room\/([A-Z]{4})/)[1];
  log("room", code);

  await Promise.all(
    guests.map(async ({ page, name }) => {
      await page.goto(`${BASE}/room/${code}`);
      await page.getByPlaceholder("Seu nome").fill(name);
      await page.getByRole("button", { name: /^Entrar/ }).click();
      await page.getByRole("button", { name: "Menu da sala" }).waitFor({ timeout: 15_000 });
    }),
  );
  if (mode !== "word") await host.page.getByRole("radio", { name: new RegExp(`^${MODE_LABEL}`) }).click();
  if (IS_KNOCKOUT) for (let left = 3; left > 1; left--) await host.page.getByRole("button", { name: "Diminuir vidas" }).click();
  else if (IS_CITY) for (let bots = 0; bots < 2; bots++) await host.page.getByRole("button", { name: "Pôr um bot na mesa" }).click();
  else for (let left = 3; left > Number(rounds); left--) await host.page.getByRole("button", { name: "Diminuir rodadas" }).click();
  if (mode === "draw") await host.page.getByRole("button", { name: /^Diminuir voltas/ }).click();
  await shot(host, "lobby");
  await shot(guests[0], "lobby");
  await host.page.waitForTimeout(800);
  await host.page.getByRole("button", { name: "Começar" }).click();

  let checked = false;
  let known = false;
  while (Date.now() < DEADLINE) {
    await Promise.all(players.map((player) => act(player).catch((error) => problems.push(`${player.name}: ${error.message.split("\n")[0]}`))));
    if (!known && players.every((player) => player.card)) {
      known = true;
      for (const player of players) player.word = viewsOf(player).at(-1)?.my.secret?.text;
      for (const player of players) {
        player.isImpostor = IS_UNAWARE
          ? players.every((other) => other === player || other.word !== player.word)
          : IS_CITY
            ? viewsOf(player).at(-1).my.role === "impostor"
            : /SUS/.test(player.card.replace(/\n/g, " "));
        if (IS_UNAWARE && !player.card.includes(player.word)) problems.push(`${player.name}'s card does not show their word`);
      }
      log("impostor:", players.filter((player) => player.isImpostor).map((player) => player.name));
    }
    // The first results tell everybody. What came before them must not have.
    if (!checked && /resultado/i.test((await phaseOf(host.page)) ?? "")) {
      checked = true;
      checkSecrets(players);
      if (IS_UNAWARE) checkUnaware(players);
      if (IS_NUMBER) checkNumber(players);
      if (ASKS) checkQuiz(players);
      if (HAS_ORDERS) checkOrders(players);
    }
    if (await host.page.getByRole("button", { name: /Revanche/ }).count()) break;
    await host.page.waitForTimeout(250);
  }
  await host.page.getByRole("button", { name: /Revanche/ }).waitFor({ timeout: 1000 });
  await host.page.waitForTimeout(6000);
  await shot(host, "podium");
  await shot(guests[0], "podium");
  log("podium reached");
  if (IS_KNOCKOUT) checkKnockout(players);
  if (IS_CITY) checkCity(players, { viewsOf, valuesOf, log, problems });
  if ((HAS_SECRET || IS_NUMBER || HAS_ORDERS) && !checked) problems.push("the secret was never checked");
  if (/^(word|sister|scale)$/.test(mode)) for (const player of players) if (!player.frames.some((frame) => frame.includes(CLUE))) problems.push(`${player.name} never read the written clue`);
  if (HAS_ORDERS && !players.some((player) => player.movedOn)) problems.push("nobody could move on from an order");
  if (mode === "draw") for (const player of players) if (!player.drew) problems.push(`${player.name} never drew`);
  const ids = await Promise.all(players.map(({ page }) => page.evaluate(() => localStorage.getItem("sus-session-id"))));
  players.forEach((player, index) => {
    ids.forEach((id, other) => {
      if (other !== index && player.frames.some((frame) => frame.includes(id))) problems.push(`${player.name} received ${NAMES[other]}'s session id`);
    });
  });
} catch (error) {
  problems.push(error.message);
} finally {
  await browser.close();
}

console.log(problems.length ? `[${mode}] FAILED\n- ${[...new Set(problems)].join("\n- ")}` : `[${mode}] OK`);
process.exit(problems.length ? 1 : 0);
