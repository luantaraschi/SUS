# SUS: como montar uma tela

Contrato da base do cliente. Quem escreve tela usa estas peças e não cria outra versão delas.

## Peças
- `@/ui`: `Button` (`tone` tomato, tungsten, paper, mint, dark; `size` sm, md, lg; `pending`), `ButtonLink`, `IconButton` (exige `label`), `TextField`, `TextArea`, `Toggle`, `Segmented`, `Stepper`, `Slider`, `Sheet` (único modal), `Confirm`, `toast(texto, "error"?)`, `Countdown`, `Sign` (placa com lâmpadas).
- Materiais em `globals.css`: `.felt` mais `.felt-<tom>`, `.paper`, `.board`, `.display`, `.display-shadow`. Camadas: `z-stage`, `z-play`, `z-blackout`, `z-curtain`, `z-front`, `z-dialog`, `z-toast`. Variante `short:` para tela baixa.
- `@/stage`: `stage.light(...)`, `stage.camera(...)`, `stage.curtain(...)`, `stage.shake()`, `stage.burst("confetti" | "fluff" | "ballots", { x, y, amount })`, `buzz(padrão)`, `Puppet`, `CAST`, `resolveCast`.
- `@/director/audio`: `playSfx`, `setMusic`, `say`, `duck`. `@/director/clock`: `serverNow()`, `useTimeline(início, marcas)`, `useBeats(início, batidas)`. A deixa de entrada de cada fase (luz, trilha, locutor) já é tocada por `Match` a partir de `director/cues.ts`: a tela só cuida do que acontece dentro da fase.
- `@/game/GameProvider`: `useGame()`, `useRound()`, `useGameMutation(api.game.match.vote)` devolve `[executar, pendente]`, já com sala, sessão, trava de toque duplo e aviso de erro.
- `src/game/drawing/`: tudo do desenho da mesa. `Paper` é a folha (`strokes`, `palette`, `only` destaca uma pessoa, `upTo` mostra até tal traço, `children` desenha por cima), `penOf` dá a cor de cada pessoa, `inkPath` e `tidyInk` cuidam da linha. `usePen` é a mão de quem desenha e `useWatched` é a de quem assiste. Quem só mostra o desenho usa `Paper` e mais nada.
- `src/game/quiz/`: as perguntas do Sósia. `useQuiz` diz quem pergunta e o que já foi lido, `QuizReading` é a leitura das respostas e `QuizBoard` é o quadro com tudo, por pergunta ou por pessoa, usado no debate e, pela folha (`QuizSheetButton`), na votação.
- `src/game/scale/`: a régua de De 0 a 10. `ScaleSign` é a placa com o tema, igual para todos, e serve em qualquer tela com `round.scale`. `Ruler` é a régua solta: `mark` (o número) e `stretch` (a faixa do impostor) são segredos, então só o cartão da pessoa ou uma tela onde tudo já foi contado pode passá-los. `Needle` é a agulha, verde na mão do impostor e vermelha para a verdade.
- `src/game/letter/` e `src/game/lives/`: o Lanterna. `LetterReel` é a roleta, que para no relógio do servidor, `PromptSign` é a placa com a letra e o tema para qualquer tela depois dela, e `Bulbs` são as vidas. `useLives()` devolve o que `CastMember lives` espera, e `undefined` nos modos sem vidas. `phases/table/Entries` é a votação em que se julga a resposta, e não a pessoa.
- `src/game/orders/`: as ordens de Três, dois, um!. `KINDS` tem o nome e a arte de cada tipo de gesto, `KindArt` desenha o tipo, `OrdersBoard` lista as ordens já lidas (`OrdersSheet` é a mesma lista atrás de um botão, para tela pequena) e `GestureTag` mostra o gesto de um bot. Só `round.orders.told` traz texto de ordem que pode ir para a mesa.
- `CastMember` põe um jogador em cena. O `layoutId` faz o boneco andar entre as telas, então cada jogador aparece no máximo uma vez por vez.

## Regras
- Fase é um componente sem props em `src/game/phases/`, ligado em `src/game/registry.tsx`. A moldura (barra, bonecos no balcão, conversa) é de `Match`. Tela que precisa da altura e já mostra os nomes liga `slim`: no celular, o balcão fica numa linha só de cabeças.
- Arte pronta: `/art/props/*.webp` (envelope-fechado, envelope-aberto, urna, cruzeta, holofote, tomate, tomate-splat, trofeu, microfone, carimbo, modo-palavra, modo-pergunta, modo-mestre, modo-desenho, modo-irmas, modo-escala, modo-lanterna, modo-sosia, modo-tres, gesto-apontar, gesto-careta, gesto-dedos), `/art/brand/logo.webp`, `/art/stage/*`.
- `m` de `motion/react-m`, nunca `motion.*` (o `LazyMotion` está em modo estrito). Os recursos carregam depois da hidratação, então conteúdo que precisa aparecer logo não pode nascer com `initial={{ opacity: 0 }}`: use CSS.
- Aba aberta desde antes da publicação pode entrar numa sala com modo ou fase que ela não conhece. `Room` confere os dois antes de montar qualquer tela e pede para atualizar a página.
- Só `transform` e `opacity` animam. Nada de `backdrop-filter` nem `filter: blur` animado.
- Verde `sus` só para o impostor, e só quando a tela já pode dizer isso.
- Nada na tela pode denunciar o papel de quem segura o celular: nem cor, nem tempo, nem som, nem vibração, nem altura do bloco.

## Ver uma tela sem partida
`/dev/cena` (só em desenvolvimento) monta qualquer fase com dados inventados:
`?phase=intro|writing|deal|speaking|drawing|asking|answering|duel|reveal|discussion|voting|runoff|verdict|guess|results|lobby|podium|order|count&mode=word|question|master|draw|sister|scale|letter|double|three&n=3..12&role=crew|impostor|master|spectator|juror&outcome=caught|stolen|escaped|tied|silent|void&host=0|1&done=0|1&sus=1..3&stress=0|1&call=0|1&missed=0|1&hint=0|1&loud=0|1&num=0..10&q=1..6&kind=point|face|fingers&bots=0..n&skip=ms`

Em `phase=drawing`, `done=1` mostra a vez de outra pessoa e `call=1` já deixa chamar a votação. Em `phase=results`, `outcome=caught&missed=1` mostra a última chance errada. `hint=0` tira a dica do impostor e `loud=1` deixa a mesa sem nada por escrito. Em Irmãs e De 0 a 10, `stress=1` põe os textos mais longos que um pacote aceita. Em De 0 a 10, `num` escolhe o número, e em `phase=guess`, `done=1` mostra a régua antes do primeiro toque. No Lanterna, `role=juror` é quem já caiu, `final=1` deixa só duas pessoas de pé e `stress=1` põe três no duelo. No Sósia, `q` diz quantas perguntas a rodada tem, e em `phase=asking`, `done=1` mostra a vez de outra pessoa. Em Três, dois, um!, `kind` escolhe o tipo do gesto, `bots` diz quantos bonecos fazem o deles, `skip` abre a fase já tantos milissegundos adiantada (`phase=count&skip=5000` cai no "já!") e `stress=1` põe cinco ordens do maior tamanho.
