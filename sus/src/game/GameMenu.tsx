"use client";

import { Copy, Share2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import type { PhaseId, PublicPlayer, RoundView } from "../../convex/game/types";
import { playSfx } from "@/director/audio";
import { SoundSettings } from "@/features/settings/SoundSettings";
import { cn } from "@/lib/cn";
import { CURTAIN_MS, Puppet, stage } from "@/stage";
import { Button, Confirm, IconButton, Sheet, toast } from "@/ui";
import { useGame, useGameMutation } from "./GameProvider";
import { HubLink } from "./HubLink";
import { useInvite } from "./lobby/useInvite";
import { modeInfo } from "./modes";

const HowToPlay = dynamic(() => import("@/features/home/HowToPlay").then((mod) => mod.HowToPlay), { ssr: false });

/** What "move on" means right now, said before the host does it. */
const SKIP: Record<PhaseId, { label: string; consequence: string }> = {
  intro: { label: "Pular a abertura", consequence: "A rodada começa já." },
  writing: { label: "Usar perguntas prontas", consequence: "O tempo do mestre acaba agora e entra um par de perguntas da casa." },
  deal: { label: "Seguir para a rodada", consequence: "A rodada começa mesmo que falte gente abrir o envelope." },
  order: { label: "Começar a contagem", consequence: "O três, dois, um começa mesmo que falte gente ler a ordem." },
  count: { label: "Seguir o show", consequence: "A ordem aparece para todo mundo e a rodada anda." },
  speaking: { label: "Passar a vez", consequence: "Quem está com a palavra perde a vez, e o foco vai para a próxima pessoa." },
  drawing: { label: "Passar a vez", consequence: "O traço fica como está, e o lápis vai para a próxima pessoa." },
  asking: { label: "Usar uma pergunta pronta", consequence: "O tempo de quem está perguntando acaba agora e entra uma pergunta da casa." },
  answering: { label: "Fechar as respostas", consequence: "Quem ainda está escrevendo fica em branco." },
  reveal: { label: "Ir para o debate", consequence: "As respostas que faltam aparecem todas de uma vez." },
  night: { label: "Acordar a cidade", consequence: "Amanhece agora, e quem ainda não escolheu fica sem escolha nesta noite." },
  dawn: { label: "Ir para o debate", consequence: "O jornal fecha e a mesa começa a conversar." },
  discussion: { label: "Abrir a votação", consequence: "O debate acaba agora e a mesa inteira vai para a urna." },
  voting: { label: "Fechar a urna", consequence: "Quem ainda não votou fica sem voto nesta rodada." },
  duel: { label: "Fechar o duelo", consequence: "Quem ainda não escreveu fica em branco e perde uma vida." },
  runoff: { label: "Fechar a urna", consequence: "Quem ainda não votou fica sem voto no desempate." },
  verdict: { label: "Pular o suspense", consequence: "A mesa vai direto para o resultado." },
  guess: { label: "Encerrar a última chance", consequence: "O palpite acaba agora, valendo o que foi enviado." },
  results: { label: "Seguir o show", consequence: "A mesa segue mesmo que falte gente confirmar." },
};

/** The same, where a blank costs a life and there are no points to lose. */
const KNOCKOUT_SKIP: Partial<typeof SKIP> = {
  answering: { label: "Fechar as respostas", consequence: "Quem ainda não escreveu fica em branco e perde uma vida." },
};

const CITY_SKIP: Partial<typeof SKIP> = {
  verdict: { label: "Pular o suspense", consequence: "A apuração acaba agora e a cidade segue." },
};

const SKIP_READING = { label: "Pular a leitura", consequence: "As respostas ficam guardadas para o debate, e a rodada segue." };

/** What "now" is for the host: the turn while people speak, the phase otherwise. */
const startOf = (round: RoundView) => round.speaking?.turnStartedAt ?? round.phaseStartedAt;

/** Each page of the menu starts at its top; the sheet keeps its scroll. */
const fromTheTop = (page: HTMLElement | null) => {
  page?.parentElement?.scrollTo(0, 0);
};

type Question = { title: string; description: string; confirmLabel: string; run: () => void };

/** Backstage: sound, invite, help and the way out. The host also gets the ropes. */
export function GameMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { isHost, me, my, players, round, room, code } = useGame();
  const router = useRouter();
  const invite = useInvite(code);
  const [kicking, setKicking] = useState(false);
  const [help, setHelp] = useState<"never" | "open" | "closed">("never");
  // The question stays filled in while its sheet slides away.
  const [question, setQuestion] = useState<Question | null>(null);
  const [asking, setAsking] = useState(false);

  const [hostSkip] = useGameMutation(api.game.match.hostSkip);
  const [restartRound] = useGameMutation(api.game.match.restartRound);
  const [backToLobby] = useGameMutation(api.game.match.backToLobby);
  const [kick] = useGameMutation(api.game.lobby.kick);
  const [leave] = useGameMutation(api.game.lobby.leave);

  useEffect(() => {
    if (open) router.prefetch("/");
  }, [open, router]);

  const others = players.filter((player) => player.id !== me.id);
  const playing = room.status === "playing" && round !== null;
  const { isKnockout = false } = modeInfo(room.modeId);
  // Out of the city, the host leaves the choices, and the talk before them, to the living. The server refuses it too.
  const isForTheLiving = round !== null && (round.gate.kind === "pick" || round.gate.kind === "vote" || round.callVote !== null);
  const hasLiving = players.some((player) => !player.isBot && round?.participantIds.includes(player.id) && !round.city?.fallen.some((entry) => entry.playerId === player.id) && !(player.id === me.id && my?.hasLeft));
  const isAway = Boolean(round?.city && (my?.city?.isGhost || my?.hasLeft)) && hasLiving;
  const skip = round && !(isAway && isForTheLiving) ? ((isKnockout && KNOCKOUT_SKIP[round.phase]) || (round.city && CITY_SKIP[round.phase]) || (round.quiz && round.phase === "reveal" ? SKIP_READING : SKIP[round.phase])) : null;

  const ask = (next: Question) => {
    playSfx("tap");
    setQuestion(next);
    setAsking(true);
  };
  const close = () => {
    onOpenChange(false);
    setKicking(false);
  };

  // The curtain falls before the seat empties, so nobody sees the door.
  const walkOut = async () => {
    playSfx("curtainClose");
    stage.curtain("closed");
    await new Promise((done) => setTimeout(done, CURTAIN_MS.close));
    if (await leave({})) router.push("/");
    else stage.curtain("open");
  };

  const askKick = (player: PublicPlayer) =>
    ask({
      title: `Tirar ${player.name}?`,
      description: player.isBot ? "O bot sai da mesa agora." : `Sai agora e não consegue voltar para esta sala.${playing ? " A rodada segue sem essa pessoa." : ""}`,
      confirmLabel: "Tirar",
      run: () => void kick({ targetId: player.id }).then((done) => done && toast(`${player.name} saiu da mesa.`)),
    });

  return (
    <>
      <Sheet
        open={open && !asking && help !== "open"}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        title={kicking ? "Tirar quem?" : "Bastidores"}
        description={kicking ? "Quem sai não volta para esta sala." : playing ? "Lá fora o relógio continua correndo." : undefined}
        footer={
          kicking ? (
            <Button tone="dark" className="w-full [--felt:var(--color-ink)]" onClick={() => setKicking(false)}>
              Voltar
            </Button>
          ) : undefined
        }
        className="no-scrollbar"
      >
        {kicking ? (
          <ul ref={fromTheTop} className="flex flex-col">
            {others.map((player) => (
              <li key={player.id} className="flex items-center gap-3 border-b border-paper/10 py-1.5 last:border-0">
                <span className="w-13 shrink-0">
                  <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="52px" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold">{player.name}</span>
                  <Status player={player} />
                </span>
                <Button tone="paper" size="sm" aria-label={`Tirar ${player.name}`} silent onClick={() => askKick(player)}>
                  Tirar
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <div ref={fromTheTop} className="flex flex-col gap-6">
            {isHost ? (
              <section aria-label="Comandos do host" className="flex flex-col gap-2">
                {playing && skip ? (
                  <Button
                    tone="tungsten"
                    className="mb-1.5 w-full"
                    silent
                    onClick={() => ask({ title: `${skip.label}?`, description: skip.consequence, confirmLabel: "Pode ir", run: () => void hostSkip({ seenAt: startOf(round) }) })}
                  >
                    {skip.label}
                  </Button>
                ) : null}
                {playing ? (
                  <Row
                    onClick={() =>
                      ask({
                        title: "Recomeçar a rodada?",
                        description: isKnockout
                          ? "Tudo desta rodada é jogado fora. Quem perdeu vida nela pega de volta, e sai outra letra."
                          : "Tudo desta rodada é jogado fora, pontos também, e os papéis são sorteados de novo.",
                        confirmLabel: "Recomeçar",
                        run: () => void restartRound({}),
                      })
                    }
                    hint="Sorteio novo, sem valer o que passou"
                  >
                    Recomeçar a rodada
                  </Row>
                ) : null}
                {room.status !== "lobby" ? (
                  <Row
                    onClick={() =>
                      ask({
                        title: "Voltar para a sala?",
                        description: playing ? `A partida acaba aqui, sem pódio${isKnockout ? "" : ", e o placar volta a zero"}. A mesa continua junta.` : "O pódio fecha para todo mundo e a mesa volta aos ajustes.",
                        confirmLabel: "Voltar",
                        run: () => void backToLobby({}),
                      })
                    }
                    hint="Para trocar modo, pacote ou ajustes"
                  >
                    Voltar todo mundo para a sala
                  </Row>
                ) : null}
                {others.length > 0 ? <Row onClick={() => setKicking(true)}>Tirar alguém da mesa</Row> : null}
              </section>
            ) : null}

            <SoundSettings />

            <section aria-label="Convite" className="paper flex -rotate-[0.6deg] items-center gap-3 py-2.5 pl-5 pr-3">
              <p className="min-w-0 flex-1 leading-tight">
                <span className="block text-base font-medium">Código da sala</span>
                <span className="display block text-4xl tracking-wide">{invite.hidden ? "Escondido" : code}</span>
              </p>
              <IconButton label="Copiar o convite" className="size-12" onClick={() => void invite.copy().then((done) => done && toast("Convite copiado."))}>
                <Copy className="size-5" strokeWidth={2.6} />
              </IconButton>
              <IconButton label="Mandar o convite" className="size-12" onClick={() => void invite.share()}>
                <Share2 className="size-5" strokeWidth={2.6} />
              </IconButton>
            </section>

            <div className="flex flex-col gap-2">
              <HubLink className="min-h-12 self-stretch rounded-[0.7rem] bg-ink/45 px-4 text-lg hover:bg-ink/75" />
              <Row onClick={() => setHelp("open")}>Como jogar</Row>
              <Row
                tone="text-blush"
                onClick={() =>
                  ask({
                    title: "Já vai?",
                    description: [
                      playing ? (isKnockout ? "A partida segue sem você, e quem volta no meio dela vai direto pro júri." : "A rodada segue sem você, e quem volta no meio da partida assiste da plateia.") : "Dá para voltar com o mesmo código.",
                      isHost && others.some((player) => !player.isBot) ? "O comando da mesa passa para outra pessoa." : "",
                    ]
                      .join(" ")
                      .trim(),
                    confirmLabel: "Sair",
                    run: () => void walkOut(),
                  })
                }
              >
                {playing ? "Sair da partida" : "Sair da sala"}
              </Row>
            </div>
          </div>
        )}
      </Sheet>

      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title={question?.title ?? ""}
        description={question?.description ?? ""}
        confirmLabel={question?.confirmLabel ?? ""}
        onConfirm={() => {
          close();
          question?.run();
        }}
      />
      {help !== "never" ? <HowToPlay open={help === "open"} onOpenChange={(next) => setHelp(next ? "open" : "closed")} /> : null}
    </>
  );
}

function Status({ player }: { player: PublicPlayer }) {
  const text = player.isBot ? "bot" : !player.isOnline ? "sem conexão" : player.isSpectator ? "na plateia" : null;
  return text ? <span className="block text-base leading-tight text-sand">{text}</span> : null;
}

/** A line of the call sheet. The whole width answers the finger. */
function Row({ onClick, hint, tone, children }: { onClick: () => void; hint?: string; tone?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => {
        playSfx("tap");
        onClick();
      }}
      className={cn(
        "min-h-12 w-full rounded-[0.7rem] bg-ink/45 px-4 py-2.5 text-left transition-[transform,background-color] duration-150 ease-out hover:bg-ink/75 active:scale-[0.985] active:duration-50",
        tone,
      )}
    >
      <span className="block text-lg font-semibold leading-snug">{children}</span>
      {hint ? <span className="block text-base leading-snug text-sand">{hint}</span> : null}
    </button>
  );
}
