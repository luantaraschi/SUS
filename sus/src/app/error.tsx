"use client";

import { useEffect } from "react";
import { Mishap } from "@/features/account/Mishap";
import { Button, ButtonLink } from "@/ui";

/** `retry` fetches the segment again; `reset` alone would replay the same failure. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Mishap
      cast="caramelo"
      light="warm"
      tomato
      title="Essa cena deu errado"
      actions={
        <>
          <Button size="lg" onClick={() => retry()}>
            Repetir a cena
          </Button>
          <ButtonLink href="/" tone="dark" size="lg" className="text-xl">
            Voltar para o começo
          </ButtonLink>
        </>
      }
    >
      <p>A plateia não perdoou. Se você estava numa sala, seu lugar continua guardado.</p>
    </Mishap>
  );
}
