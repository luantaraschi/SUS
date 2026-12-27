import type { Award, PublicPlayer } from "../../convex/game/types";
import { castImage, resolveCast } from "@/stage/cast";
import type { ModeInfo } from "./modes";
import { plural } from "./phases/finale/people";
import { AWARDS, isChampion, scoreText, seatsOf, speechOf, stepsOf, type Standing, type Step } from "./phases/finale/standings";

/**
 * The podium as a 4:5 picture, painted on this device and only on request.
 * Loaded on demand by ShareButton, so it costs nothing until then.
 */
const WIDTH = 1080;
const HEIGHT = 1350;
const FLOOR = 1010;
const INK = "#1a0f12";
const PAPER = "#fff0d6";
const TUNGSTEN = "#ffb732";
const SAND = "#d9bf9d";
const RISE: Record<number, number> = { 1: 250, 2: 180, 3: 125 };

type Ctx = CanvasRenderingContext2D;

function load(src: string, isRemote = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Without CORS the canvas could not be exported.
    if (isRemote) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

async function loadPuppet(player: PublicPlayer, pose: "base" | "flagra") {
  if (player.avatar.imageUrl) {
    try {
      return { image: await load(player.avatar.imageUrl, true), isPhoto: true };
    } catch {
      // The host refuses to lend the photo: the puppet stands in.
    }
  }
  const { id } = resolveCast(player.avatar.seed);
  const image = await load(castImage(id, pose)).catch(() => load(castImage(id, "base")));
  return { image, isPhoto: false };
}

/** next/font hides the family behind a generated name. */
function families() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim() || "sans-serif";
  return { display: read("--font-londrina"), body: read("--font-gabarito") };
}

function fit(ctx: Ctx, text: string, font: (size: number) => string, size: number, width: number, min = 24) {
  let current = size;
  ctx.font = font(current);
  while (current > min && ctx.measureText(text).width > width) {
    current -= 2;
    ctx.font = font(current);
  }
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

function glow(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, "rgb(0 0 0 / 0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function plank(ctx: Ctx, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const tile = (image.width / image.height) * height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  for (let left = x; left < x + width; left += tile) ctx.drawImage(image, left, y, tile, height);
  ctx.restore();
}

export async function paintPoster({
  standings,
  awards,
  secret,
  isKnockout,
  host,
}: {
  standings: Standing[];
  awards: Award[];
  secret: ModeInfo["secret"];
  isKnockout: boolean;
  host: string;
}): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");

  const { display, body } = families();
  const big = (size: number) => `900 ${size}px ${display}`;
  const text = (size: number, weight = 600) => `${weight} ${size}px ${body}`;
  const crates = seatsOf(stepsOf(standings));
  const speech = speechOf(standings, isKnockout);
  const onStage = crates.flatMap((crate) => crate.standings.slice(0, 4).map(({ player }) => ({ player, isCheering: isChampion(crate, crates) })));

  const [set, ledge, logo, trophy, puppets] = await Promise.all([
    load("/art/stage/palco-retrato.webp"),
    load("/art/stage/bancada.webp"),
    load("/art/brand/logo.webp"),
    load("/art/props/trofeu.webp"),
    Promise.all(onStage.map(({ player, isCheering }) => loadPuppet(player, isCheering ? "flagra" : "base"))),
    document.fonts.load(big(40)),
    document.fonts.load(text(30)),
  ]);
  const faces = new Map(onStage.map(({ player }, index) => [player.id, puppets[index]]));

  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.drawImage(set, 0, 0, WIDTH, (set.height / set.width) * WIDTH);
  glow(ctx, 240, 120, 760, "rgb(255 183 50 / 0.34)");
  glow(ctx, 840, 120, 760, "rgb(255 143 122 / 0.3)");
  glow(ctx, WIDTH / 2, FLOOR, 640, "rgb(240 68 46 / 0.32)");
  ctx.drawImage(logo, WIDTH / 2 - 190, 84, 380, 190);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = INK;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = PAPER;
  ctx.fillText(fit(ctx, speech.title, big, 118, 860, 46), WIDTH / 2, 392);
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = SAND;
  ctx.fillText(fit(ctx, speech.note, text, 36, 860), WIDTH / 2, 444);

  paintSteps();
  plank(ctx, ledge, 0, FLOOR, WIDTH, 74);
  paintTable();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("empty canvas");
  return new File([blob], "sus-podio.jpg", { type: "image/jpeg" });

  function paintSteps() {
    if (!ctx) return;
    const heads = (step: Step) => Math.min(4, step.standings.length) + (step.place === 1 ? 0.35 : 0);
    const total = crates.reduce((sum, step) => sum + heads(step), 0);
    const unit = Math.min(290, 880 / total);
    let x = (WIDTH - unit * total - 10 * (crates.length - 1)) / 2;

    for (const step of crates) {
      const width = unit * heads(step);
      const rise = RISE[step.place];
      const top = FLOOR - rise;
      const cast = step.standings.slice(0, 4);
      const slot = width / cast.length;
      const size = Math.min(slot * 1.06, top - 456);

      cast.forEach(({ player }, index) => {
        const face = faces.get(player.id);
        if (!face) return;
        const left = x + slot * index + (slot - size) / 2;
        const y = top - size * 0.98;
        if (!face.isPhoto) return ctx.drawImage(face.image, left, y, size, size);
        const radius = size * 0.38;
        const [cx, cy] = [left + size / 2, y + size * 0.52];
        ctx.save();
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        const side = Math.min(face.image.width, face.image.height);
        ctx.drawImage(
          face.image,
          (face.image.width - side) / 2,
          (face.image.height - side) / 2,
          side,
          side,
          cx - radius,
          cy - radius,
          radius * 2,
          radius * 2,
        );
        ctx.restore();
      });

      const wood = ctx.createLinearGradient(0, top, 0, FLOOR);
      wood.addColorStop(0, "#7a1521");
      wood.addColorStop(1, "#33090f");
      ctx.fillStyle = wood;
      ctx.fillRect(x, top, width, rise);
      ctx.fillStyle = "rgb(26 15 18 / 0.45)";
      for (let seam = x + 58; seam < x + width - 8; seam += 58) ctx.fillRect(seam, top, 3, rise);
      plank(ctx, ledge, x, top, width, 42);

      const isFirst = step.place === 1;
      const people = step.standings.length > 4 ? plural(step.standings.length, "pessoa", "pessoas") : null;
      ctx.fillStyle = isFirst ? TUNGSTEN : PAPER;
      if (people) ctx.fillText(fit(ctx, people, (size) => text(size, 700), 38, width - 20), x + width / 2, top + 86);
      else {
        cast.forEach(({ player }, index) => {
          const label = fit(ctx, player.name, (size) => text(size, 700), isFirst ? 40 : 34, slot - 16, 24);
          ctx.fillText(label, x + slot * (index + 0.5), top + 86);
        });
      }
      if (step.place < 3) {
        ctx.fillStyle = PAPER;
        ctx.font = big(isFirst ? 142 : 82);
        ctx.fillText(String(step.place), x + width / 2, FLOOR - (isFirst ? 26 : 16));
      }
      if (isChampion(step, crates) && step.standings.length < 4) ctx.drawImage(trophy, x + width - 82, top - 112, 132, 132);
      x += width + 10;
    }
  }

  function paintTable() {
    if (!ctx) return;
    ctx.fillStyle = INK;
    ctx.fillRect(0, FLOOR + 74, WIDTH, HEIGHT - FLOOR - 74);
    const columns = standings.length > 4 ? 2 : 1;
    const perColumn = Math.ceil(standings.length / columns);
    const width = columns === 2 ? 440 : 560;
    const line = Math.min(46, 180 / perColumn);
    const size = Math.min(34, line * 0.86);
    const left = (WIDTH - width * columns - 60 * (columns - 1)) / 2;
    standings.forEach((standing, index) => {
      const { player, place } = standing;
      const x = left + Math.floor(index / perColumn) * (width + 60);
      const y = FLOOR + 118 + (index % perColumn) * line;
      ctx.textAlign = "left";
      ctx.fillStyle = SAND;
      ctx.font = big(size);
      ctx.fillText(String(place), x, y);
      ctx.fillStyle = PAPER;
      ctx.fillText(fit(ctx, player.name, text, size, width - (isKnockout ? 190 : 130), 20), x + 50, y);
      ctx.textAlign = "right";
      ctx.fillStyle = TUNGSTEN;
      ctx.font = big(size * 1.1);
      ctx.fillText(scoreText(standing, isKnockout), x + width, y);
    });
    ctx.textAlign = "center";
    ctx.fillStyle = SAND;
    const prize = awards[0];
    const owner = prize && standings.find((entry) => entry.player.id === prize.playerId);
    const line2 = owner
      ? `${AWARDS[prize.id].title}: ${owner.player.name} ${AWARDS[prize.id].fact(prize.value, secret)}`
      : isKnockout
        ? "Uma letra, um tema e ninguém se entende"
        : "Tem alguém mentindo nessa mesa";
    ctx.fillText(fit(ctx, `${line2}.  ${host}`, text, 28, 960, 20), WIDTH / 2, HEIGHT - 26);
  }
}

/** Plain text for chats that do not take pictures. */
export function posterText(standings: Standing[], isKnockout: boolean, origin: string): string {
  const table = standings.map((standing) => `${standing.place}. ${standing.player.name}: ${scoreText(standing, isKnockout)}`);
  return [`SUS: ${speechOf(standings, isKnockout).title}`, ...table, `Monta a sua mesa: ${origin}`].join("\n");
}
