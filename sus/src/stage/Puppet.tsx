"use client";

import { memo, useState, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { castImage, hashSeed, resolveCast } from "./cast";

export type PuppetProps = {
  seed: string;
  /** Account photo. Shown as a cardboard cut-out on a stick. */
  imageUrl?: string | null;
  /** "flagra" is the caught-in-the-act face: mouth open, eyes wide. */
  pose?: "base" | "flagra";
  idle?: boolean;
  talking?: boolean;
  /** Load both faces up front, for moments that swap the pose on a beat. */
  eager?: boolean;
  className?: string;
  /** CSS width hint for srcset, e.g. "96px". */
  sizes?: string;
};

/** A bust that fills the width of its parent. Decorative: name it nearby. */
export const Puppet = memo(function Puppet({
  seed,
  imageUrl,
  pose = "base",
  idle = true,
  talking = false,
  eager = false,
  className,
  sizes = "128px",
}: PuppetProps) {
  const entry = resolveCast(seed);
  // A photo that was replaced or taken down gives way to the puppet.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const photo = imageUrl && imageUrl !== brokenUrl ? imageUrl : null;
  const hash = hashSeed(seed);
  const timing = {
    "--beat": `${3.4 + (hash % 17) / 10}s`,
    "--offset": `${-((hash >>> 5) % 40) / 10}s`,
  } as CSSProperties;

  return (
    <div
      aria-hidden
      className={cn("puppet", className)}
      data-idle={idle && !talking ? "" : undefined}
      data-talking={talking ? "" : undefined}
      style={timing}
    >
      <div className="puppet-body">
        {photo ? (
          <PhotoCutout imageUrl={photo} onBroken={() => setBrokenUrl(photo)} />
        ) : (
          (["base", "flagra"] as const).map((face) =>
            face === pose || eager ? (
              // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
              <img
                key={face}
                src={castImage(entry.id, face)}
                srcSet={`${castImage(entry.id, face, 256)} 256w, ${castImage(entry.id, face)} 768w`}
                sizes={sizes}
                alt=""
                width={768}
                height={768}
                decoding="async"
                draggable={false}
                className="puppet-face"
                style={face === pose ? undefined : { opacity: 0 }}
              />
            ) : null,
          )
        )}
      </div>
    </div>
  );
});

function PhotoCutout({ imageUrl, onBroken }: { imageUrl: string; onBroken: () => void }) {
  return (
    <>
      <span className="absolute bottom-0 left-1/2 h-1/3 w-[9%] -translate-x-1/2 rounded-t-sm bg-paper-deep" />
      <span className="absolute inset-x-[9%] top-[8%] aspect-square rounded-full bg-paper p-[4%] shadow-[0_0.3rem_0.7rem_rgb(10_4_6/0.45)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote user photo */}
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          onError={onBroken}
          className="h-full w-full rounded-full object-cover"
        />
        <span className="absolute inset-[3%] rounded-full border-2 border-dashed border-velvet/70" />
      </span>
    </>
  );
}
