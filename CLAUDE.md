# SUS

Jogo de dedução social em tempo real, em português, para grupos com um celular por pessoa. O app inteiro fica em `sus/`: rode tudo de lá, nunca da raiz.

## Comandos (dentro de `sus/`)
- `npx convex dev`: backend. Sem conta do Convex, `CONVEX_AGENT_MODE=anonymous npx convex dev` sobe um backend só nesta máquina. Precisa estar rodando para gerar `convex/_generated`, que é commitado.
- `npm run dev`: cliente em `localhost:3000`.
- `npm run typecheck`, `npm run lint`, `npm test`. No Node 24.19 para Windows, o processo dos testes `chaos` às vezes cai ("Worker exited unexpectedly") ou corrompe texto. É o Node: repita com o 22, `npx -y -p node@22 -c "node node_modules/vitest/vitest.mjs run"`. No 22 é raro, mas também acontece: rode de novo os arquivos que caíram.
- `npm run e2e -- word 1` (`word`, `question`, `master`, `draw`, `sister`, `scale`, `letter`, `city`, `double` ou `three`, e o número de rodadas): quatro navegadores jogam uma partida inteira contra o servidor de desenvolvimento. Usa o Chrome instalado. `BASE_URL` e `SHOTS=<pasta>` são opcionais.
- `npm run build` roda `convex codegen` antes, então precisa do backend configurado. Na Vercel, sem credencial, usa o `_generated` commitado.

## Arquitetura
- `convex/game/`: motor. `machine.ts` cuida de fases, prazos e avanço e não conhece modo nenhum. Cada modo é um arquivo em `convex/game/modes/`.
- `convex/game/view.ts`: única porta de saída do estado da partida. O cliente assina uma consulta (`game/api:view`) e recebe só o que aquela pessoa pode saber.
- `convex/game/types.ts`: contrato entre servidor e tela.
- `src/stage` (cenário, luz, cortina, bonecos), `src/director` (relógio do servidor, deixas de luz e som), `src/ui` (peças), `src/game` (partida), `src/features` (início, conta, ajustes).
- Regras do jogo, prazos e API: `docs/remake/especificacao.md`. Direção de arte: `docs/remake/arte.md`.

## Quando ler mais
- Vai criar ou mudar uma tela: `docs/remake/cliente.md`. Ele também ensina a abrir qualquer fase sem partida, em `/dev/cena`.
- Vai criar um modo de jogo: `docs/remake/novo-modo.md`.
- Vai publicar: `sus/DEPLOYMENT.md`.

## Regras que não dá para adivinhar
- **Segredo não sai do servidor.** Em `view.ts`, escreva campo a campo, nunca espalhe um documento (`...doc`). `sessionId` é credencial: não aparece em nenhuma resposta. Papel, palavra e voto só saem quando a mesa toda já pode saber, e nem tempo, ordem ou mensagem de erro podem entregar.
- **Nada trava.** Toda fase tem prazo no servidor. Quem muda o estado da partida chama `maybeAdvance` no fim, que pode rodar quantas vezes for.
- **Erro para o jogador** é `fail("frase em português")`, de `convex/game/errors.ts`. Erro comum chega à tela como "Server Error" em produção.
- **Pontos não são guardados no jogador.** O placar é a soma do resultado das rodadas.
- **Tabelas legadas** no fim do `schema.ts` ainda têm linhas em produção. Sem limpar os dados antes, tirar uma delas do schema faz a publicação falhar.
- **Suspense segue o relógio do servidor** (`useTimeline`, `useBeats`), nunca `setTimeout` a partir da montagem. É o que faz a mesa ver o veredito junta, inclusive quem recarregou a página. Efeito que transforma hora do servidor em temporizador depende de `useClockEpoch()`, porque a primeira tela monta antes de o relógio ser acertado. Texto pela metade no fim do prazo: `useLastCall`.
- `motion.*` quebra em tempo de execução, porque o `LazyMotion` está em modo estrito. Use `m` de `motion/react-m`.
- `@convex-dev/auth` está numa versão 0.0.x. Atualize sozinho, com login testado.

## Convenções
- Código, comentários e commits em inglês (Conventional Commits). Texto de tela em português, com acento.
- Mudou regra do motor, atualiza `especificacao.md` e entra teste em `convex/game/__tests__`. `harness.helper.ts` monta uma mesa em poucas linhas.
