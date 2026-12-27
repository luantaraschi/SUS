# SUS: como criar um modo de jogo

O motor não conhece nenhum modo pelo nome. Um modo é uma seleção de fases mais as regras dele. O teste `convex/game/__tests__/fourthMode.test.ts` registra um modo inventado e joga até o pódio sem tocar em mais nada, e serve de exemplo.

## Servidor
1. `convex/game/types.ts`: acrescente o id em `MODE_IDS`.
2. `convex/game/modes/<id>.ts`: exporte um `ModeDefinition` (o tipo está comentado em `modes/definition.ts`).
   - `phases` é o caminho da rodada. Cada fase diz quanto dura, quem ela espera e qual vem depois. As prontas estão em `modes/shared.ts`: `intro`, `deal`, `speaking`, `takingTurns`, `writing`, `answering`, `reveal`, `discussion`, `voting`, `runoff`, `verdict`, `guess`, `results`.
   - `secretFor` decide o que cada papel recebe, `score` decide os pontos.
   - `impostorIsUnaware: true` esconde do impostor que ele é o impostor até o veredito. Nesse caso, nenhuma recusa ou erro pode sair só para um dos lados. O exemplo com palavras é `modes/sister.ts`, e o teste dele compara a visão do impostor com a de um tripulante.
   - `clueProblem` diz por que uma pista escrita é recusada, em português, ou `null`. Sem ele, vale a regra comum: a pista não pode conter a palavra do cartão de quem fala. A recusa não pode ensinar nada ao impostor: ou ela é igual para todos os papéis, ou depende só do que está escrito no cartão da própria pessoa. O exemplo é `modes/scale.ts`, que usa uma de cada.
   - `answerProblem` faz o mesmo com perguntas e respostas escritas, e depende só do texto e do cartão de quem escreve. `answerLength` encurta a resposta. O exemplo é `modes/double.ts`.
3. `convex/game/modes/index.ts`: uma linha.
4. Teste em `convex/game/__tests__`, com o `Game` de `harness.helper.ts`: uma rodada inteira e o que cada papel enxerga em cada fase. Além dele, um `chaos.<id>.test.ts` de três linhas, que joga noites aleatórias com o modo:
   ```ts
   import { chaos } from "./chaos.helper.js";

   chaos("<id>");
   ```

Modo com fases que já existem não mexe em `machine.ts`. Só mexe em `view.ts` se a mesa precisar ver algo novo. Aí o campo nasce público ou secreto por inteiro: em De 0 a 10, `round.scale` leva a régua e nunca o número.

Segredo que vira público no meio de uma fase usa `revealAt` e `tell`, na própria fase: o servidor grava a mudança naquele instante, e a visão só lê o que já foi gravado. Nunca mande o texto com uma hora marcada para a tela mostrar. Segredo que muda ao longo da rodada usa `deals: true` na fase que entrega cada um. O exemplo dos dois é `modes/three.ts`.

Fase jogada uma pessoa por vez nasce de `takingTurns(voltas)`. `turns` diz o que cada vez deixa na mesa: `"clue"` (pista, pode ser vazia) ou `"stroke"` (traço). As duas passam por `match:passTurn`. `callVoteTo` diz para onde vai o pedido de votação, e `callVoteOpen` segura esse pedido até uma condição, como as voltas mínimas do Desenho. Sem `callVoteOpen`, vale a fase toda. O exemplo é `modes/draw.ts`.

Modo sem impostor e sem pontos usa `isKnockout: true`: a rodada tira vidas (`convex/game/lives.ts`), quem fica sem vida vira `juror`, e a partida dura até sobrar uma pessoa. `result.losses` guarda o que cada rodada tirou, e as vidas são recontadas a partir dela a cada rodada. `dealAt` diz em que fase o conteúdo é sorteado, quando não é na entrega dos envelopes. `answerProblem` diz por que uma resposta é recusada, e `redeals: true` numa fase sorteia conteúdo novo ao entrar nela. No cliente, o par é `isKnockout`, em `modes.ts`. O exemplo é `modes/letter.ts`.

Modo com papéis próprios e várias noites numa rodada só tem como exemplo `modes/city.ts`, com as regras em `convex/game/city.ts`, os textos e tempos em `gazette.ts` e a visão em `cityView.ts`. O que ele usa e outro modo pode reaproveitar:
- `dealRoles` sorteia papéis além de `impostor` e `crew`, e `canGoOn` troca a regra de quando a rodada é anulada.
- `gate: "pick"` espera a escolha de cada pessoa em `eligible`. `leastMs` segura a fase por um tempo mínimo, para a pressa de alguém não contar nada, e vale também para o host. Com esse `gate`, `doneIds` só leva a própria pessoa, e a mesa recebe `doneCount`.
- `revealAt` e `tell` guardam o que a fase já decidiu e só gravam na visão na hora de contar. Use sempre que o resultado existir antes de a mesa poder saber.
- `winsBySide` dá a vitória ao lado inteiro, a partir do motivo de ponto `winSide`, em vez de a quem somou mais.
- `isHushed` fecha a conversa dos vivos, `isHaunted` libera os sustos e `canAbstain` aceita voto em ninguém.
- `content: null` é modo sem pacote. Na sala, `playbill` em `src/game/modes.ts` ocupa o lugar do pacote.

Fase em que uma pessoa escreve uma pergunta para a mesa leva `asks: true`: o motor escolhe quem pergunta, oferece as prontas (`convex/game/asking.ts`) e guarda tudo em `round.quiz`. O `answering` que vem depois grava em `lap` o número da pergunta. Onde as fases são curtas e se repetem, `keepsCalls: true` mantém os pedidos de votação de uma para a outra. O exemplo é `modes/double.ts`.

Uma fase pode se repetir na mesma rodada. Na votação, só conta a última passagem por ela, mesmo que ninguém tenha votado. Para decidir se já passou, compare o `phaseSeq` dos envios em `table.submissions` com o de `table.round`. A pontuação de voto certo (`allVotes`) olha a última `voting` e a última `runoff`.

## Cliente
1. `src/game/modes.ts`: nome, frase, arte, ajustes que o host pode mexer e os textos do modo. Se uma fala gravada do locutor não servir, `lines` troca por outra. Se o que se diz na vez não se chama pista, `talk` traz os nomes e as frases. Modo com `impostorIsUnaware` no servidor leva `susIsUnaware` aqui. O TypeScript acusa se faltar. Tela nenhuma compara id de modo: se precisar de uma diferença nova, ela vira campo aqui.
2. Arte do modo em `public/art/props/modo-<id>.webp`, no estilo de `arte.md`.
3. Uma cena em `src/features/home/HowToPlay.tsx` que ensina o modo jogando.
4. O modo em `e2e/match.mjs`: o nome em `MODE_LABEL` e o que cada pessoa faz na fase nova. Se o impostor não pode saber o segredo, o modo entra em `HAS_SECRET`. Se ele joga com uma palavra sem saber que é o impostor, entra também em `IS_UNAWARE`, que acha o impostor pela palavra diferente e confere se algo antes do veredito o denuncia. Segredo que aparece em todo canto, como um algarismo, não dá para procurar como texto: em De 0 a 10, `checkNumber` confere campo por campo, e um campo numérico novo na visão precisa entrar em `COUNTERS` para o teste passar. O que é grande vai em arquivo próprio, como `e2e/city.mjs`. Segredo que fica público durante a rodada pede a hora da chegada: em Três, dois, um!, `checkOrders` confere que nenhuma ordem chegou ao impostor antes do fim da contagem.

O varal de modos da sala se ajusta sozinho à quantidade: os modos dividem a largura e, quando não cabem, ele desliza até o escolhido.

Arquivo de `convex/game` que a tela também importa usa `"./vizinho"`, sem `.js`, nos próprios imports (nos de tipo tanto faz). Com `.js`, o servidor e os testes funcionam e só o Next quebra.

## Fase nova
1. Id em `PHASE_IDS`, no `types.ts`.
2. Construtor em `modes/shared.ts`, ou no arquivo do modo se for só dele.
3. Tela em `src/game/phases/`, uma linha em `src/game/registry.tsx`, a deixa de luz e som em `src/director/cues.ts` e o texto do host para adiantar a fase em `SKIP`, no `src/game/GameMenu.tsx`. O TypeScript cobra as três.
4. Se ela pode mostrar as respostas da mesa, entra em `ANSWERS_SHOWN`, no `view.ts`. Fora da lista, elas ficam escondidas.
5. Se ela mostra algo novo, o campo entra em `RoundView` ou `MyRoundView` e é preenchido em `view.ts`, com a decisão de quem pode ver. Escreva o teste do que não pode aparecer.
6. Dados inventados em `src/game/dev/fixtures.ts`, para abrir a tela em `/dev/cena`.

## Ajuste novo de sala
1. `RoomSettings` em `types.ts` e `settingsValidator` em `validators.ts`. O campo novo entra como `v.optional`: há salas gravadas sem ele, e um campo obrigatório barra a publicação.
2. Padrão em `DEFAULT_SETTINGS` e limite em `updateSettings`, no `lobby.ts`. Valor na `roomView`, em `view.ts`, com o padrão para sala antiga.
3. Controle em `src/game/lobby/SettingsDesk.tsx` e o nome dele em `settings` dos modos que o usam, em `src/game/modes.ts`.

## Papel, envio ou motivo de ponto novo
São listas fechadas em `types.ts` e `validators.ts`. Papel novo também pede o texto do envelope em `src/game/phases/opening/secret.ts` e uma decisão em `view.ts` sobre quem pode saber dele. Motivo de ponto novo pede o texto no resultado.

## Conteúdo novo
Há oito tipos: `word` (`convex/defaultWordPacks.ts`), `question` (`convex/defaultContent.ts`), `drawing` (`convex/defaultDrawingPacks.ts`), `pair` (`convex/defaultPairPacks.ts`), `scale` (`convex/defaultScalePacks.ts`), `theme` (`convex/defaultThemePacks.ts`), `order` (`convex/defaultOrderPacks.ts`) e `double` (`convex/defaultDoublePacks.ts`). As perguntas prontas do Sósia ficam em `convex/readyQuestions.ts`: as gerais e as de cada pacote oficial, cada uma com respostas neutras para os bots. Pergunta pronta precisa servir para qualquer nome do pacote e não pode conter nenhum deles, e os testes de `doublePacks.test.ts` conferem isso. Um tipo novo entra em `ContentKind` e `CATALOG`, no `convex/game/content.ts`, em `contentKindValidator`, no `convex/packs.ts`, e em `content`, no `src/game/modes.ts`.

Se qualquer um dos dois lados do item puder ir para a mesa, como em `pair`, `altAliases` guarda os apelidos do segundo e `drawContent` sorteia o lado. Se o segredo não está no pacote, como o número de `scale`, é `drawContent` que o sorteia, e o que a mesa inteira vê vai num campo próprio do conteúdo da rodada.

As pessoas escrevem pacotes de `word`, `question`, `pair`, `scale`, `theme` e `order`. `customKindOf`, no `content.ts`, diz qual deles serve para cada tipo: `drawing` aproveita os de palavras, e `double`, os de `pair`. Reaproveitar assim não mexe em banco nem em tela. Um tipo que as pessoas também escrevem entra em `mode`, na tabela `customPacks` do `schema.ts`, em `customKindValidator`, no `convex/packs.ts`, com os limites e as mensagens de erro dele em `RULES`, no mesmo arquivo, e na tela de pacotes, em `src/features/account`.
