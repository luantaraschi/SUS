import type { Metadata } from "next";
import Link from "next/link";
import { PaperPage, type PaperSection } from "@/features/account/PaperPage";

export const metadata: Metadata = {
  title: "Privacidade",
  description: "O que o SUS guarda, por quanto tempo, quem vê e como pedir para apagar.",
};

const GITHUB = "https://github.com/luantaraschi";

// Keep in step with convex/schema.ts and convex/game/janitor.ts.
const SECTIONS: PaperSection[] = [
  {
    title: "Quem cuida do jogo",
    body: (
      <p>
        O SUS é um projeto independente de Luan Taraschi, sem empresa por trás. O contato é pelo{" "}
        <a href={GITHUB}>GitHub</a> ou pelo Relatar, no fim desta página.
      </p>
    ),
  },
  {
    title: "O que fica no seu navegador",
    body: (
      <p>
        Um número aleatório que identifica o aparelho e devolve seu lugar se a página recarregar. Também seu nome, seu boneco, os
        ajustes de som, o rascunho de pacote e, com conta, a sessão aberta. Limpar os dados do site apaga tudo isso.
      </p>
    ),
  },
  {
    title: "O que uma sala guarda",
    body: (
      <>
        <p>
          Enquanto a sala existe, o servidor guarda nome, boneco ou foto, papel, pistas, desenhos, respostas, votos, palpites, pontos, mensagens
          e reações.
        </p>
        <ul>
          <li>
            Quem está na sala vê seu nome, seu boneco e o que você escreve. O voto aparece com seu nome no veredito, e o papel, no
            fim da rodada.
          </li>
          <li>O bilhete mandado para quem é mestre chega sem nome.</li>
          <li>Quem tem o código consegue ver o nome do host antes de entrar.</li>
        </ul>
        <p>A sala é apagada quando a última pessoa sai, ou depois de cerca de um dia sem ninguém.</p>
      </>
    ),
  },
  {
    title: "O que fica depois da partida",
    body: (
      <p>
        Um resumo para o seu histórico: data, código da sala, modo, lugar, pontos e contagens, como quantas vezes você foi o SUS. As
        frases que você escreveu não entram. Sem conta, o resumo fica ligado ao número do seu aparelho.
      </p>
    ),
  },
  {
    title: "Se você criar conta",
    body: (
      <>
        <ul>
          <li>Seu e-mail e, no lugar da senha, um embaralhado dela que não dá para ler de volta.</li>
          <li>Entrando com o Google, o nome, o e-mail e a foto que ele informa. A senha do Google nunca passa por aqui.</li>
          <li>Nome no jogo, boneco, foto enviada e seus pacotes.</li>
          <li>As partidas já jogadas neste aparelho, que passam para a conta.</li>
        </ul>
        <p>
          A foto fica num endereço da internet que abre para quem tiver o link. Não use uma que você não mostraria à mesa.
        </p>
      </>
    ),
  },
  {
    title: "Quando você relata um problema",
    body: (
      <p>
        Vão junto a mensagem, a página, o navegador, o tamanho da tela, o número do aparelho e, se houver, a sua conta. Serve só para
        achar o defeito.
      </p>
    ),
  },
  {
    title: "Com quem isso é dividido",
    body: (
      <p>
        Os dados ficam no Convex, serviço que roda o servidor e o banco do jogo. As páginas vêm da Vercel, que, como toda hospedagem,
        recebe o endereço IP de quem acessa. O Google participa só se você entrar por ele. O SUS não tem anúncio, não usa ferramenta de rastreamento e não vende dados. Apoio por Pix acontece no app do seu banco, fora daqui.
      </p>
    ),
  },
  {
    title: "Por quanto tempo",
    body: (
      <p>
        Conta, histórico, pacotes, fotos e relatos ficam até alguém pedir para apagar ou o projeto fazer uma limpeza. Uma foto
        trocada e partidas de versões antigas também podem continuar no banco. Pacotes você apaga na hora, no próprio jogo.
      </p>
    ),
  },
  {
    title: "Seus direitos",
    body: (
      <p>
        A LGPD garante, no artigo 18, que você peça acesso, correção ou exclusão dos seus dados. Peça pelo Relatar, no fim desta página, de preferência com
        a conta aberta, para dar para saber que é você. O pedido é atendido à mão, por uma pessoa.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <PaperPage
      title="Privacidade"
      lead="Dá para jogar sem cadastro. O SUS guarda o que a partida precisa para funcionar e, se você quiser conta, o que ela precisa para lembrar de você."
      updated="2026-12-26"
      sections={SECTIONS}
      after={
        <p>
          Leia também os <Link href="/termos">termos de uso</Link>.
        </p>
      }
    />
  );
}
