import type { Metadata } from "next";
import { Mishap } from "@/features/account/Mishap";
import { ButtonLink } from "@/ui";

export const metadata: Metadata = { title: "Porta errada" };

export default function NotFound() {
  return (
    <Mishap
      cast="caramelo"
      light="suspense"
      title="Você abriu a porta errada"
      actions={
        <ButtonLink href="/" size="lg">
          Voltar para o palco
        </ButtonLink>
      }
    >
      <p>Aqui só tem um vira-lata que jura que não comeu o cenário. A página que você procura não existe.</p>
    </Mishap>
  );
}
