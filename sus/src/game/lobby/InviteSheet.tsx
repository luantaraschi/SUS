"use client";

import { Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button, Sheet } from "@/ui";
import type { Invite } from "./useInvite";

/** Big enough to scan from the other side of the table. */
export function InviteSheet({
  code,
  invite,
  open,
  onOpenChange,
}: {
  code: string;
  invite: Invite;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Aponta a câmera"
      description={invite.hidden ? "O código está escondido. O QR também entrega a sala." : "Quem ler cai direto na mesa."}
      footer={
        <Button tone="tungsten" className="w-full" icon={<Share2 aria-hidden className="size-5" strokeWidth={3} />} onClick={() => void invite.share()}>
          Mandar o convite
        </Button>
      }
    >
      {invite.hidden ? (
        <div className="grid min-h-60 place-items-center">
          <Button tone="dark" className="[--felt:var(--color-ink)]" onClick={() => invite.setHidden(false)}>
            Mostrar mesmo assim
          </Button>
        </div>
      ) : (
        <div className="paper mx-auto flex w-[min(100%,58dvh,26rem)] flex-col items-center rotate-[0.5deg] p-[5%] pb-3">
          <QRCodeSVG value={invite.url} level="M" marginSize={0} bgColor="transparent" fgColor="#1a0f12" title={`QR da sala ${code}`} className="h-auto w-full" />
          <p className="display mt-3 text-6xl tracking-wide">{code}</p>
        </div>
      )}
    </Sheet>
  );
}
