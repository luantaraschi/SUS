import type { Metadata } from "next";
import Link from "next/link";
import { PaperPage, type PaperSection } from "@/features/account/PaperPage";

export const metadata: Metadata = {
  title: "Termos",
  description: "As regras fora do jogo: respeito na sala, o que você escreve e o que o SUS não promete.",
};

const SECTIONS: PaperSection[] = [
  {
    title: "Mentir pode, maltratar não",
    body: (
      <>
        <p>Blefar é o jogo. Isto aqui não é:</p>
        <ul>
          <li>Ofender, perseguir ou discriminar alguém.</li>
          <li>Publicar conteúdo ilegal, sexualmente explícito ou dados pessoais de outra pessoa.</li>
          <li>Fingir ser alguém de verdade para enganar fora da brincadeira.</li>
          <li>Usar robô, explorar falha ou atrapalhar o funcionamento das salas.</li>
        </ul>
        <p>Achou uma falha? Conte pelo Relatar, no fim desta página.</p>
      </>
    ),
  },
  {
    title: "Quem abre a sala manda nela",
    body: (
      <p>
        O host escolhe modo, pacote e tempos, adianta fases e pode tirar gente da sala. Se ele sair, outra pessoa da mesa assume. Quem
        chega com a partida andando assiste.
      </p>
    ),
  },
  {
    title: "O que você escreve",
    body: (
      <p>
        Nomes, fotos, pistas, desenhos, respostas, mensagens e pacotes são seus, e a responsabilidade por eles também. Você permite que o jogo
        guarde e mostre esse conteúdo à sala, só para a partida acontecer. Não escreva aqui nada que precise ficar em segredo.
      </p>
    ),
  },
  {
    title: "Sua conta",
    body: (
      <p>
        É opcional. Use uma senha que você não usa em outro lugar e guarde bem: por enquanto não existe recuperação de senha pelo
        jogo. Contas e salas usadas para maltratar gente ou derrubar o serviço podem ser removidas.
      </p>
    ),
  },
  {
    title: "O que o SUS não promete",
    body: (
      <p>
        O jogo é gratuito e feito por uma pessoa. Ele pode mudar, sair do ar, ter defeito ou perder dados, sem aviso. No limite do que
        a lei permite, o projeto não responde por prejuízo que venha disso, nem por conteúdo de quem joga. Seus direitos previstos em
        lei continuam valendo.
      </p>
    ),
  },
  {
    title: "Apoio",
    body: <p>O Pix é uma contribuição espontânea. Não compra vantagem, item nem prioridade.</p>,
  },
  {
    title: "Se estes termos mudarem",
    body: <p>A data lá em cima muda junto. Continuar jogando depois disso vale como aceite da versão nova.</p>,
  },
];

export default function TermsPage() {
  return (
    <PaperPage
      title="Termos de uso"
      lead="Jogando o SUS, você aceita estas regras. São curtas de propósito."
      updated="2026-12-26"
      sections={SECTIONS}
      after={
        <p>
          Leia também a página de <Link href="/privacidade">privacidade</Link>, que diz o que fica guardado.
        </p>
      }
    />
  );
}
