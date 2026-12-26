/**
 * Four browsers play a whole match against the running app and backend.
 *
 *   npx convex dev      (terminal 1)
 *   npm run dev         (terminal 2)
 *   npm run e2e -- word 1        mode (word, question, master, draw), rounds
 *
 * Besides reaching the podium, it reads what the server sends to the impostor's
 * browser: the secret must never be there before the reveal.
 * Uses the installed Chrome. BASE_URL and SHOTS (a folder) are optional.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [mode = "word", rounds = "1"] = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
const NAMES = ["Ana", "Bia", "Caio", "Duda"];
const MODE_LABEL = { word: "Palavra", question: "Pergunta", master: "Mestre", draw: "Desenho" }[mode];
/** In these the impostor must not know what the rest of the table was given. */
const HAS_SECRET = mode === "word" || mode === "draw";
const DEADLINE = Date.now() + (60 + Number(rounds) * 110) * 1000;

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
  const player = { name, page, frames: [], secret: null, isImpostor: false, acted: new Set() };
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${name} console: ${message.text().slice(0, 240)}`);
  });
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => player.frames.push(String(payload))));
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
    if (await tap(page, "abra com um toque")) {
      await page.waitForTimeout(700);
      player.card = await page.locator("main").innerText();
      await shot(player, "envelope-aberto");
      await tap(page, "Fechar");
      player.secret = true;
    }
  }
  await tap(page, "Já decorei", 150);

  if (/pistas/i.test(phase)) await tap(page, "Falei!", 150);
  if (/cilada/i.test(phase)) {
    const boxes = page.locator("main textarea");
    if ((await boxes.count()) >= 2 && !(await boxes.first().inputValue())) {
      await boxes.nth(0).fill("Quantas horas você dorme por noite?");
      await boxes.nth(1).fill("Quantas horas você passa no celular por dia?");
      await tap(page, "Entregar");
    }
  }
  if (/^Rodada \d+\. Responda/.test(phase)) {
    const box = page.getByPlaceholder("Escreva sua resposta");
    if ((await box.count()) && !(await box.inputValue().catch(() => "x"))) {
      await box.fill(`Umas ${NAMES.indexOf(player.name) + 5}`);
      await tap(page, "Entregar");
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
    const target = player.name === "Ana" ? /^Votar em Bia/ : /^Votar em (Ana|Caio|Duda)/;
    if (!(await page.getByText("Tá na urna", { exact: false }).count())) {
      await choice.filter({ hasNotText: "zzz" }).and(page.getByLabel(target)).first().click({ timeout: 400 }).catch(() => undefined);
      await tap(page, /^Votar em [^.]+$/);
    }
  }
  if (/última chance/i.test(phase)) {
    const box = page.locator("main input");
    if (await box.count()) {
      await box.first().fill("jabuticaba").catch(() => undefined);
      await tap(page, /^É ess[ae]!$/);
    }
  }
  if (/resultado/i.test(phase)) await tap(page, "Bora pra próxima", 150);
}

function checkSecrets(players) {
  const crew = players.filter((player) => player.card && !player.isImpostor);
  const impostor = players.find((player) => player.isImpostor);
  if (!HAS_SECRET) return;
  if (!impostor || !crew.length) return problems.push("could not tell the impostor from the crew");
  // Everything up to the frame that opens the results, where it becomes public.
  const reveal = impostor.frames.findIndex((frame) => frame.includes('"phase":"results"'));
  const before = impostor.frames.slice(0, reveal < 0 ? undefined : reveal).join("");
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
  for (let left = 3; left > Number(rounds); left--) await host.page.getByRole("button", { name: "Diminuir rodadas" }).click();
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
      for (const player of players) player.isImpostor = /SUS/.test(player.card.replace(/\n/g, " "));
      log("impostor:", players.filter((player) => player.isImpostor).map((player) => player.name));
    }
    // The first results tell everybody. What came before them must not have.
    if (!checked && /resultado/i.test((await phaseOf(host.page)) ?? "")) {
      checked = true;
      checkSecrets(players);
    }
    if (await host.page.getByRole("button", { name: /Revanche/ }).count()) break;
    await host.page.waitForTimeout(250);
  }
  await host.page.getByRole("button", { name: /Revanche/ }).waitFor({ timeout: 1000 });
  await host.page.waitForTimeout(6000);
  await shot(host, "podium");
  await shot(guests[0], "podium");
  log("podium reached");
  if (HAS_SECRET && !checked) problems.push("the secret was never checked");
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
