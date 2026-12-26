# SUS: como criar um modo de jogo

O motor não conhece nenhum modo pelo nome. Um modo é uma seleção de fases mais as regras dele. O teste `convex/game/__tests__/fourthMode.test.ts` registra um modo inventado e joga até o pódio sem tocar em mais nada, e serve de exemplo.

## Servidor
1. `convex/game/types.ts`: acrescente o id em `MODE_IDS`.
2. `convex/game/modes/<id>.ts`: exporte um `ModeDefinition` (o tipo está comentado em `modes/definition.ts`).
   - `phases` é o caminho da rodada. Cada fase diz quanto dura, quem ela espera e qual vem depois. As prontas estão em `modes/shared.ts`: `intro`, `deal`, `speaking`, `writing`, `answering`, `reveal`, `discussion`, `voting`, `runoff`, `verdict`, `guess`, `results`.
   - `secretFor` decide o que cada papel recebe, `score` decide os pontos.
   - `impostorIsUnaware: true` esconde do impostor que ele é o impostor até o veredito.
3. `convex/game/modes/index.ts`: uma linha.
4. Teste em `convex/game/__tests__`, com o `Game` de `harness.helper.ts`: uma rodada inteira e o que cada papel enxerga em cada fase.

Modo com fases que já existem não mexe em `machine.ts` nem em `view.ts`.

Uma fase pode se repetir na mesma rodada. Na votação, só conta a última passagem por ela, mesmo que ninguém tenha votado. Para decidir se já passou, compare o `phaseSeq` dos envios em `table.submissions` com o de `table.round`. A pontuação de voto certo (`allVotes`) olha a última `voting` e a última `runoff`.

## Cliente
1. `src/game/modes.ts`: nome, frase, arte, ajustes que o host pode mexer e os textos do modo. O TypeScript acusa se faltar. Tela nenhuma compara id de modo: se precisar de uma diferença nova, ela vira campo aqui.
2. Arte do modo em `public/art/props/modo-<id>.webp`, no estilo de `arte.md`.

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
Hoje há dois tipos, `word` e `question` (`convex/defaultWordPacks.ts` e `convex/defaultContent.ts`). Um terceiro tipo pede mudança em `convex/game/content.ts`, na tabela `customPacks` e na tela de pacotes.
