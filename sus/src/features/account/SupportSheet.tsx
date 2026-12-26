"use client";

import { Check, Copy } from "lucide-react";
import * as m from "motion/react-m";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/director/audio";
import { useIdentity } from "@/lib/identity";
import { Puppet } from "@/stage";
import { Button, Sheet } from "@/ui";

const PIX_KEY = "998f5509-a89d-4b95-8ae2-9bb00ca3c8ce";
const PIX_CODE =
  "00020126880014BR.GOV.BCB.PIX0136998f5509-a89d-4b95-8ae2-9bb00ca3c8ce0226Muito obrigado pelo apoio!5204000053039865802BR5925Luan Antoni Taraschi Ramo6009SAO PAULO62140510qcsVJz4z986304252C";
const NUBANK_URL = "https://nubank.com.br/cobrar/12kdqf/69b978ef-7b9c-468e-b001-28e6b786f0ad";
const COPIED_MS = 2600;

export function SupportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { avatarSeed } = useIdentity();
  const [copied, setCopied] = useState<"code" | "key" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (which: "code" | "key") => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(which === "code" ? PIX_CODE : PIX_KEY);
      setCopied(which);
      playSfx("ready");
      timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    } catch {
      setCopied("failed");
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Passar o chapéu"
      description="O SUS é de graça e sem anúncio. Se a noite foi boa, um Pix de qualquer valor ajuda a manter o palco aceso."
      footer={
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            tone={copied === "code" ? "mint" : "tomato"}
            className="w-full"
            icon={copied === "code" ? <Check aria-hidden className="size-7" strokeWidth={3.5} /> : <Copy aria-hidden className="size-6" strokeWidth={3} />}
            onClick={() => copy("code")}
          >
            {copied === "code" ? "Copiado" : "Copiar código Pix"}
          </Button>
          <p aria-live="polite" className="grid min-h-11 place-items-center text-center text-base text-sand">
            {copied === "failed"
              ? "O navegador não deixou copiar. Segure a chave acima para selecionar."
              : copied === "code"
                ? "Agora cole no app do banco."
                : copied === "key"
                  ? "Chave copiada."
                  : null}
            {copied === null ? (
              <a
                href={NUBANK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-paper underline decoration-tungsten decoration-2 underline-offset-4"
              >
                Ou pague pela página do Nubank
              </a>
            ) : null}
          </p>
        </div>
      }
    >
      {/* The puppet holds the sign up from behind. */}
      <div className="mx-auto flex w-fit flex-col items-center pt-1">
        <m.div initial={{ y: "55%" }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 17, delay: 0.18 }} className="-mb-3 w-24 short:hidden">
          <Puppet seed={avatarSeed} sizes="96px" />
        </m.div>
        <figure className="paper z-1 -rotate-1 px-3 pb-3 pt-3 text-center">
          <QRCodeSVG
            value={PIX_CODE}
            size={216}
            level="M"
            marginSize={3}
            bgColor="#fff0d6"
            fgColor="#1a0f12"
            title="QR Code do Pix para Luan Taraschi"
            className="mx-auto size-[min(13rem,25dvh)]"
          />
          <figcaption className="mt-1.5 text-base">Aponte a câmera do app do banco</figcaption>
        </figure>
        <button
          type="button"
          onClick={() => copy("key")}
          className="mt-3 min-h-11 max-w-full select-text rounded-paper px-2 text-base text-sand [overflow-wrap:anywhere] hover:text-paper"
        >
          <span className="font-semibold">Chave:</span> {PIX_KEY}
          <span className="sr-only">. Copiar a chave</span>
        </button>
      </div>
    </Sheet>
  );
}
