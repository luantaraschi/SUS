"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button, Sheet, Slider } from "@/ui";

const MAX_BYTES = 10 * 1024 * 1024;
const MIN_SIDE = 160;
const OUTPUT_SIDE = 512;
const MAX_ZOOM = 4;
const KEY_STEP = 0.04;

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

export type PhotoSource = { url: string; width: number; height: number };

/** Opens the file and says, in words for the screen, why it will not do. */
export async function readPhoto(file: File): Promise<PhotoSource> {
  if (!file.type.startsWith("image/")) throw new Error("Isso não é uma imagem. Escolha uma foto JPG, PNG ou WebP.");
  if (file.size > MAX_BYTES) {
    const size = (file.size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    throw new Error(`Essa foto tem ${size} MB e o limite é 10 MB. Escolha uma menor.`);
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Este navegador não abre esse tipo de foto. Tente uma JPG, PNG ou WebP.");
  }
  if (Math.min(image.naturalWidth, image.naturalHeight) < MIN_SIDE) {
    URL.revokeObjectURL(url);
    throw new Error(`Foto pequena demais. Ela precisa de pelo menos ${MIN_SIDE} pontos em cada lado.`);
  }
  return { url, width: image.naturalWidth, height: image.naturalHeight };
}

/** Offsets are shares of the frame, so they mean the same at any screen size. */
type Frame = { zoom: number; x: number; y: number };

function clampFrame({ zoom, x, y }: Frame, { width, height }: PhotoSource): Frame {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const side = Math.min(width, height);
  const limitX = ((width / side) * z - 1) / 2;
  const limitY = ((height / side) * z - 1) / 2;
  return { zoom: z, x: Math.min(limitX, Math.max(-limitX, x)), y: Math.min(limitY, Math.max(-limitY, y)) };
}

async function cutSquare(source: PhotoSource, { zoom, x, y }: Frame): Promise<Blob> {
  const image = new Image();
  image.src = source.url;
  await image.decode();
  const side = Math.min(source.width, source.height) / zoom;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = OUTPUT_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff0d6"; // JPEG has no transparency.
  ctx.fillRect(0, 0, OUTPUT_SIDE, OUTPUT_SIDE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    source.width / 2 - x * side - side / 2,
    source.height / 2 - y * side - side / 2,
    side,
    side,
    0,
    0,
    OUTPUT_SIDE,
    OUTPUT_SIDE,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty canvas"))), "image/jpeg", 0.88),
  );
}

/** Drag, pinch, wheel, slider or arrows until the face sits in the cut-out. */
export function PhotoCropper({
  source,
  onClose,
  onUse,
}: {
  source: PhotoSource;
  onClose: () => void;
  /** Resolves to an error for the screen, or null when the photo went up. */
  onUse: (photo: Blob) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(true);
  const [frame, setFrame] = useState<Frame>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const move = (change: (frame: Frame) => Frame) => setFrame((now) => clampFrame(change(now), source));

  // React listens to wheel passively, and this one has to hold the page still.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      setFrame((now) => clampFrame({ ...now, zoom: now.zoom * Math.exp(-event.deltaY * 0.0015) }, source));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [source]);

  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setHeld(true);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const last = fingers.current.get(event.pointerId);
    if (!last) return;
    const before = spread();
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = spread();
    const size = event.currentTarget.offsetWidth;
    const share = 1 / fingers.current.size;
    move((now) => {
      const grow = before && after ? after / before : 1;
      return {
        zoom: now.zoom * grow,
        x: now.x * grow + ((event.clientX - last.x) / size) * share,
        y: now.y * grow + ((event.clientY - last.y) / size) * share,
      };
    });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(event.pointerId);
    if (fingers.current.size === 0) setHeld(false);
  };
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    move((now) => ({ ...now, x: now.x + step[0] * KEY_STEP, y: now.y + step[1] * KEY_STEP }));
  };

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTimeout(onClose, 250); // after the sheet has gone down
  };
  const use = async () => {
    setBusy(true);
    setError(null);
    const problem = await cutSquare(source, frame).then(onUse, () => "Não deu para recortar essa foto. Tente outra.");
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    setOpen(false);
    setTimeout(onClose, 250);
  };

  const side = Math.min(source.width, source.height);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title="Enquadre a foto"
      description="Arraste para posicionar. A mesa vê só o que está dentro do círculo."
      footer={
        <>
          {error ? (
            <p role="alert" className="pb-3 text-base font-semibold text-blush">
              {error}
            </p>
          ) : null}
          <Button size="lg" className="w-full" pending={busy} onClick={use}>
            {busy ? "Enviando" : "Usar essa foto"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 pb-1 pt-2">
        <div
          ref={box}
          role="group"
          aria-label="Foto. Use as setas para posicionar."
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={keys}
          className="relative aspect-square w-[min(100%,20rem,44dvh)] cursor-grab touch-none select-none overflow-hidden rounded-paper bg-ink [container-type:size] active:cursor-grabbing"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob */}
          <img
            src={source.url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
            style={{
              width: `${(source.width / side) * 100}cqw`,
              height: `${(source.height / side) * 100}cqw`,
              transform: `translate(-50%, -50%) translate(${frame.x * 100}cqw, ${frame.y * 100}cqw) scale(${frame.zoom})`,
            }}
          />
          {/* The cardboard around the hole, thinner while a finger is down. */}
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-[3%] rounded-full shadow-[0_0_0_50cqw_rgb(42_22_27)] transition-opacity duration-200 ${held ? "opacity-70" : "opacity-90"}`}
          />
          <span aria-hidden className="pointer-events-none absolute inset-[3%] rounded-full border-2 border-dashed border-paper" />
        </div>
        <Slider
          label="Aproximar"
          value={(frame.zoom - 1) / (MAX_ZOOM - 1)}
          onChange={(value) => move((now) => ({ ...now, zoom: 1 + value * (MAX_ZOOM - 1) }))}
          disabled={busy}
        />
      </div>
    </Sheet>
  );
}
