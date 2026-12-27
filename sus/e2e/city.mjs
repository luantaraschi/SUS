/**
 * What the four browsers do in "Cidade dorme", and what they must never have read.
 * Two bots fill the town. The first day nobody is sent away, so that the empty
 * house gets votes; from the second on the living go after the killer. Whoever
 * vanishes asks for a scare and talks to the other ghosts.
 */
const ROLE_WORDS = /^(impostor|angel|detective)$/;
/** Words of the screen that only the held card may say. */
const ROLE_NAMES = /Assassino|Detetive|Anjo|Cidadão/;
const beyondTalk = (name) => `Do outro lado, ${name}`;

/** The newest state, read from the end: a city sends far too many to go through them all at every step. */
function latest(player) {
  for (let index = player.frames.length - 1; index >= 0; index--) {
    const frame = player.frames[index];
    if (!frame.startsWith("{") || !frame.includes('"phase"')) continue;
    const value = (JSON.parse(frame).modifications ?? []).map((entry) => entry.value).findLast((entry) => entry?.round && entry.my);
    if (value) return value;
  }
  return null;
}

export async function actInCity(player, { everybody, tap, shot, problems }) {
  const { page, name } = player;
  const view = latest(player);
  if (!view?.round.city) return;
  const { round, my, me, players } = view;
  const { night } = round.city;
  const nameOf = (id) => players.find((one) => one.id === id)?.name;
  const isGhost = my.city?.isGhost ?? false;
  player.did ??= new Set();
  const once = (key) => !player.did.has(key) && player.did.add(key);

  if (isGhost && /^(night|discussion|voting)$/.test(round.phase)) {
    if (once(`ghost-${round.phase}`)) await shot(player, `fantasma-${round.phase}`);
    if (!player.scared) player.scared = await tap(page, "Assombrar", 200);
    if (!player.talked && (await tap(page, /^Falar com a mesa/, 200))) {
      const box = page.getByRole("textbox", { name: "Mensagem para os fantasmas" });
      await box.fill(beyondTalk(name), { timeout: 1500 });
      await box.press("Enter");
      await page.waitForTimeout(900);
      await shot(player, "conversa-do-alem");
      player.talked = true;
      await page.keyboard.press("Escape");
    }
  }

  if (round.phase === "night" && !isGhost && my.city && my.city.pickId === null && once(`night-${night}`)) {
    await page.getByText("Toque numa casa").waitFor({ timeout: 4000 });
    await page.waitForTimeout(500);
    const words = await page.locator("main").innerText();
    (player.nights ??= new Map()).set(night, words);
    if (ROLE_NAMES.test(words)) problems.push(`${name}'s night screen says a role`);
    if (night === 1) {
      const envelope = page.locator("main").getByRole("button", { name: /Segure para abrir/ });
      const spot = await envelope.boundingBox();
      await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(600);
      if (!ROLE_NAMES.test(await page.locator("body").innerText())) problems.push(`${name} held the envelope and read no role`);
      await shot(player, "espiando");
      await page.mouse.up();
    }
    // A killer in one of the browsers goes after a person, so that there is a ghost to watch.
    const doors = page.getByRole("button", { name: /^Marcar a casa de / });
    const labels = await doors.evaluateAll((all) => all.map((door) => door.getAttribute("aria-label")));
    const others = labels.filter((label) => !label.endsWith(" você"));
    const human = my.role === "impostor" && others.find((label) => everybody.some((one) => label === `Marcar a casa de ${one.name}`));
    const label = human || others[(night + name.length + everybody.indexOf(player)) % others.length];
    // The houses hang from threads and never stand still, which is all `force` gives up on.
    await page.getByRole("button", { name: label, exact: true }).click({ timeout: 1500, force: true });
    await page.waitForTimeout(500);
    await shot(player, `noite-${night}`);
  }

  if (round.phase === "discussion" && !isGhost) {
    if (me.isHost) {
      if (!(await tap(page, "Abrir a urna", 100)) && (await tap(page, "Abrir votação", 200))) await tap(page, "Abrir a urna", 800);
    } else if (!round.callVote?.byIds.includes(me.id)) await tap(page, "Quero votar", 200);
  }

  if (/^(voting|runoff)$/.test(round.phase) && !isGhost && my.city && !my.voteTargetId && !my.city.votedNobody) {
    const killer = everybody.map((one) => latest(one)).find((seen) => seen?.my.role === "impostor")?.me.id;
    const wanted = night > 1 && killer !== me.id && round.candidateIds.includes(killer) ? new RegExp(`^Votar em ${nameOf(killer)}\\.`) : "Votar para ninguém sair hoje";
    // The booth of the vote may still be leaving while the one of the runoff comes in.
    const seat = page.getByRole("button", { name: wanted }).last();
    if ((await seat.getAttribute("aria-pressed", { timeout: 400 })) !== "true") await seat.click({ timeout: 400 });
    await tap(page, /^Votar em [^.]+$/, 1000);
  }

  if (round.phase === "results") {
    if (once("film")) {
      await page.waitForTimeout(2500);
      await shot(player, "final");
    }
    await tap(page, "Pular", 150);
  }
}

function* leaves(value, path = []) {
  if (value === null || typeof value !== "object") yield [path.join("."), value];
  else for (const [key, inner] of Object.entries(value)) yield* leaves(inner, Array.isArray(value) ? path : [...path, key]);
}

/** While somebody lives, their browser knows its own role and nothing else, and all of them look the same. */
export function checkCity(players, { viewsOf, valuesOf, log, problems }) {
  const truth = viewsOf(players[0]).find(({ round }) => round.result?.city)?.round.result;
  if (!truth) return problems.push("the city never told the truth at the end");
  const roleOf = new Map(truth.city.roles.map(({ playerId, role }) => [playerId, role]));
  let read = 0;
  const shapes = new Map();
  for (const player of players) {
    const leaked = (what) => problems.push(`SECRET LEAKED: ${player.name} received ${what}`);
    const views = viewsOf(player);
    const mine = roleOf.get(views[0].me.id);
    for (const { round, my, me } of views) {
      if (my.role !== mine) problems.push(`${player.name} played as ${my.role} and ended as ${mine}`);
      if (round.phase === "results") break;
      if (round.result) leaked("the result");
      if (round.verdict?.accusedIsImpostor) leaked("whether the city was right");
      if (round.city.haunt && Object.keys(round.city.haunt).sort().join() !== "at,id,kind") leaked("more than the scare");
      if (my.city.isGhost) continue;
      if (round.city.beyond) leaked("what only ghosts see");
      if (my.role !== "impostor" && my.city.partnerIds.length + my.city.partnerPicks.length > 0) leaked("who the killers are");
      if (my.role !== "detective" && my.city.findings.length > 0) leaked("an answer of the detective");
      for (const [path, value] of leaves({ round, my })) {
        read += 1;
        if (typeof value === "string" && ROLE_WORDS.test(value) && path !== "my.role") leaked(`"${value}" in ${path}`);
      }
      const shape = JSON.stringify([round.phase, Object.keys(my).sort(), Object.keys(my.city).sort(), Object.keys(round).sort(), Object.keys(round.city).sort()]);
      shapes.set(round.phase, (shapes.get(round.phase) ?? new Set()).add(shape));
      if (me.id !== views[0].me.id) problems.push(`${player.name} changed seats`);
    }
    // What the ghosts said to one another, in anything a living browser was sent.
    const fell = views.findIndex(({ my }) => my.city.isGhost);
    if (fell < 0) {
      const end = player.frames.findIndex((frame) => frame.includes('"phase":"results"'));
      const before = player.frames.slice(0, end < 0 ? undefined : end).join("");
      for (const ghost of players) if (ghost.talked && before.includes(beyondTalk(ghost.name))) leaked(`what the ghost of ${ghost.name} said`);
    }
  }
  for (const [phase, set] of shapes) if (set.size > 1) problems.push(`${phase} has another shape for some role`);

  // Same words on every phone, before anybody taps. Only the first night has all four awake.
  const first = new Set(players.map(({ nights }) => nights?.get(1)));
  if (first.has(undefined) || first.size !== 1) problems.push(`the first night does not read the same for everybody: ${JSON.stringify([...first])}`);

  const seen = viewsOf(players[0]);
  if (!seen.some(({ round }) => round.city.days.some(({ ballots }) => ballots.some(({ targetId }) => targetId === null)))) problems.push("nobody voted for nobody to leave");
  const ghosts = players.filter(({ talked }) => talked);
  if (ghosts.some(({ scared }) => scared) && !seen.some(({ round }) => round.city.haunt)) problems.push("a ghost asked for a scare that never came");
  for (const ghost of ghosts) if (!valuesOf(ghost).some((value) => JSON.stringify(value ?? null).includes(beyondTalk(ghost.name)))) problems.push(`the ghost of ${ghost.name} never read their own words`);
  log("outcome:", truth.outcome, "| nights:", truth.city.nights.length, "| roles:", players.map((player) => `${player.name} ${roleOf.get(viewsOf(player)[0].me.id)}`).join(", "));
  log("ghosts that talked:", ghosts.map(({ name }) => name), "| values read while alive:", read);
  if (!read) problems.push("sanity: nothing was read");
}
