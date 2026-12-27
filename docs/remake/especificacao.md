# SUS: especificação do remake

Leia junto: [arte.md](arte.md) e `sus/convex/game/types.ts`, que é o contrato entre servidor e tela.

## Princípios
1. **Um palco só.** `/room/[code]` cobre lobby, partida e pódio. O cenário e os bonecos nunca desmontam: entre as fases mudam luz, cortina e posição.
2. **O segredo mora no servidor.** O cliente recebe só `GameView`, montado campo a campo por papel e fase. Nada de `...resto`. `sessionId` é credencial e nunca sai do servidor.
3. **Nada trava.** Toda fase tem prazo no servidor, e toda ação, saída ou queda reavalia o avanço.
4. **Modo é dado, não `if`.** Um modo novo é um arquivo em `convex/game/modes/` mais, se precisar, uma tela de fase no registro do cliente.
5. **O suspense é de todos.** Vereditos e revelações seguem o relógio do servidor, então a mesa inteira vê junto.

## Regras
| | Palavra `word` | Pergunta `question` | Mestre `master` | Desenho `draw` | Irmãs `sister` | De 0 a 10 `scale` | Lanterna `letter` | Sósia `double` | Três, dois, um! `three` |
|---|---|---|---|---|---|---|---|---|---|
| Mínimo | 3 | 3 | 4 (mestre + 3) | 3 | 3 | 3 | 3 | 3 | 3 |
| Segredo | palavra; o impostor recebe dica ou nada | pergunta; o impostor recebe outra parecida | igual à Pergunta | tema; o impostor recebe dica ou nada | palavra; o impostor recebe a irmã dela | número de 0 a 10; o impostor recebe uma faixa ou nada | nenhum: letra e tema são de todos | nome; o impostor recebe o sósia dele | uma ordem por gesto; o impostor recebe só o tipo dela |
| O impostor sabe? | sim | sim | só no veredito | sim | só no veredito | sim | não há impostor | só no veredito | sim |
| Fases | intro, deal, speaking, discussion, voting, (runoff), verdict, (guess), results | intro, deal, answering, reveal, discussion, voting, (runoff), verdict, results | intro, writing, answering, reveal, discussion, voting, (runoff), verdict, results | intro, deal, drawing, discussion, voting, (runoff), verdict, (guess), results | as da Palavra | as da Palavra | intro, answering, reveal, discussion, voting, (duel, runoff) até 2 vezes, verdict, results | intro, deal, (asking, answering, reveal) por pergunta, discussion, voting, (runoff), verdict, (guess), results | intro, (order, count) por gesto, discussion, voting, (runoff), verdict, results |

- **Impostores:** teto por quem pode receber o papel, sem o mestre: até 6 = 1, de 7 a 9 = 2, 10 ou mais = 3. Peso menor para quem foi impostor há pouco, nunca zero. Com 3 ou mais humanos na mesa, bot não é impostor nem conta para o teto.
- **Mestre:** definido antes do sorteio dos impostores. Até a revelação, cada pessoa vê no debate a pergunta que recebeu, e a plateia não vê nenhuma. `masterId` nulo faz rodízio. Pode escolher o impostor ou sortear.
- **Fala:** ordem sorteada, `laps` voltas, prazo por turno (0 = sem limite). Pista escrita opcional. O servidor recusa pista que contenha a palavra do cartão de quem fala. O impostor da Palavra não tem palavra no cartão, então a pista dele nunca é recusada: a recusa entregaria a palavra. Ausente é pulado.
- **Desenho:** uma folha só para a mesa. Na ordem sorteada, cada pessoa faz um traço por volta e entrega. Prazo por turno igual ao da fala. A mesa vê o traço nascer (`sketch`), e é o último rascunho que fica se o tempo acabar. Sem rascunho, a vez passa em branco. Ausente é pulado.
  - Voltas: a votação só pode ser chamada depois de `drawLaps` voltas (1 a 5, padrão 2). O desenho segue até alguém chamar, por no máximo mais 3 voltas, e aí o debate começa sozinho. O traço que estava sendo feito quando a votação abre fica na folha.
  - Giz: a folha é um quadrado de 1024 unidades. Cada traço tem até 160 pontos e 2400 unidades de comprimento, para ninguém desenhar tudo sozinho. O formato está em `convex/game/ink.ts`, usado pelo servidor e pela tela.
  - Traço é público na hora: `round.drawing` sai igual para todos em todas as fases do modo. O servidor só recusa traço malformado, nunca pelo que ele parece.
- **Irmãs:** a mesa sabe que alguém recebeu outra palavra e ninguém sabe se é o seu caso. Até a revelação do veredito, o servidor diz ao impostor que ele é `crew`, e a visão dele tem os mesmos campos que a dos outros. Só a palavra muda. Toda tela antes disso é igual para os dois em texto, tempo e altura.
  - Pista: vale a palavra do próprio cartão, para todo mundo. O impostor é recusado se disser a dele, como qualquer um, e pode dizer a da mesa sem aviso nenhum. Os apelidos da palavra (`aliases`) não contam aqui, só no palpite: recusar um apelido mostraria de que lado a pessoa está.
  - Última chance: o impostor descobre no veredito e tenta a palavra da mesa. Repetir a palavra do próprio cartão nunca vale como acerto. A palavra dele aparece para todos no resultado.
  - Pacote escrito pelas pessoas: o par é recusado quando um palpite serviria para as duas palavras (`areAlike`, em `text.ts`), como em Menino e Menina.
  - Bots: nunca escrevem pista que contenha uma das duas palavras.
- **De 0 a 10:** a régua da rodada (`round.scale`: o tema e o que valem o 0 e o 10) é pública desde o começo e igual para todos, plateia inclusive. O segredo é o número sorteado nela. Na sua vez, cada pessoa dá um exemplo que valha aquele número.
  - Dica: o impostor recebe uma faixa de cinco números seguidos ("Entre 4 e 8"), sempre dentro da régua e sempre com o número dentro. A faixa é sorteada antes, e o número sai dela com chance igual para os cinco, então nenhum lugar da faixa vale mais como chute. As duas faixas das pontas saem mais, para o 0 e o 10 não ficarem raros demais. Sem dica, ele joga só com a régua.
  - Exemplo escrito: um número solto ("7", "nota sete", "entre 6 e 8") é recusado para qualquer papel, com a mesma frase. Um exemplo que contenha o número do próprio cartão, em algarismo ou por extenso ("os sete anões", para um 7), é recusado só para a tripulação. O impostor não tem o número no cartão, então nunca ouve essa recusa: ela confirmaria o número. "Um" por extenso não conta como 1, porque quase sempre é artigo.
  - Última chance: só vale um número inteiro de 0 a 10, e só o exato rouba a rodada. Errar por um é errar.
  - Bots: não entendem do tema, então dizem a altura ("Passa da metade com folga"), com uma folga de até 2 para cada lado, para que a frase de um bot não entregue o número. O da tripulação mira no número, e o impostor num número qualquer da faixa, ou da régua inteira se não tiver dica.
- **Lanterna:** ninguém é impostor e ninguém faz ponto. Saem uma letra e um tema (`round.prompt`, públicos), cada pessoa escreve o seu, e o que a mesa votar como pior custa uma vida. São `lives` vidas (1 a 5, padrão 3). Quem fica sem nenhuma vira jurado: não escreve, mas debate e vota. A partida não tem número de rodadas e acaba quando sobra uma pessoa com vida.
  - Letra: uma fase que recebe resposta (`answering`, `duel`) começa com 4,5 s de roleta, no relógio do servidor. A folha só aparece na tela depois dela, e o prazo já conta com esse tempo. A letra sai das iniciais dos exemplos do tema, sem repetir enquanto houver outra. Tema escrito pelas pessoas não tem exemplo e usa as 17 letras comuns.
  - Resposta: de 2 a 40 letras, começando com a letra, sem contar acento nem artigo ("O Pagador" é P). Com artigo estrangeiro ou indefinido valem as duas ("The Beatles" é T ou B). A regra é uma só (`pickProblem`, em `letter.ts`) no servidor e na tela.
  - Em branco: perde a vida direto, e a votação do pior acontece entre quem escreveu. Se ninguém escreveu, ninguém perde. Se só uma pessoa escreveu, a rodada vai do reveal para o resultado.
  - Empate: duelo só entre os empatados, com letra e tema novos, e a mesa vota de novo. Em branco no duelo perde sem votação. Depois de dois duelos empatados, a sorte decide (`verdict.how` igual a `lot`). Se não há mais ninguém na mesa para julgar além dos empatados, a sorte decide direto, sem duelo. Antes da revelação, a tela sabe entre quem é o sorteio (`verdict.drawIds`), mas não em quem caiu. Se ninguém votou na primeira votação, ninguém perde.
  - Quem falta: a partida começa com 3 pessoas ou mais, e daí em diante bastam 2 com vida, com ou sem jurados. Quem está na mesa sem sinal joga em branco, e perde vida por isso, desde a primeira rodada. Se quem ia perder a vida sai da mesa, ninguém paga no lugar (`result.hasFled`).
  - Jurados: quem chega com a partida andando também entra como jurado, então nunca alcança quem está desde o começo.
  - Fim: além de sobrar um, três rodadas seguidas sem ninguém perder vida nem sair da mesa encerram a partida. A ordem do pódio é a das vidas que restam e, sem vidas, a da rodada em que cada um caiu (`ranking[].outAt`). Quem caiu junto divide o lugar.
  - Bots: respondem com o exemplo do pacote ou com uma bobagem da mesma letra (`sillyPicks.ts`).
- **Sósia:** cada um recebe um nome, e o impostor recebe o sósia dele. O lado que vai para a mesa é sorteado, como em Irmãs, e valem as mesmas regras de quem não sabe: o servidor diz ao impostor que ele é `crew`, e só o nome do cartão muda. A plateia não vê nome nenhum até o veredito.
  - Perguntas: `questions` por rodada (1 a 6, padrão 3). Pergunta uma pessoa por vez. Ninguém repete enquanto alguém da mesa não perguntou, e entre iguais vai quem perguntou menos na partida. O sorteio não olha papel nem nome. A mesa vê quem está escrevendo.
  - Prontas: quatro por vez, escolhidas no servidor pelo pacote da partida, nunca pelo nome. `swapQuestions` traz outras quatro. Não se repetem na partida enquanto houver novas. Pacote escrito pelas pessoas e a Mistureba usam só as perguntas gerais. Tocar numa pronta já a envia.
  - Sem pergunta no fim do prazo, ou se quem pergunta sai ou cai, entra uma das quatro oferecidas, marcada como da casa (`isHouse`).
  - Resposta: todo mundo responde, inclusive quem perguntou, em até 50 letras. A pergunta tem até 100, e o `?` do fim é posto quando falta.
  - Recusa: nem pergunta nem resposta pode ter o nome do próprio cartão ou um apelido dele, com a mesma frase para todos. O nome do outro lado passa sem aviso, porque a recusa contaria que ele existe. Pergunta pronta não passa por essa conferência.
  - Votação: pode ser chamada depois da primeira pergunta lida. Os pedidos atravessam as fases curtas (`keepsCalls`) e só zeram no debate. A pergunta interrompida pela urna some da mesa, e as respostas dela não aparecem para ninguém.
  - Mesa: `round.quiz` leva as perguntas e, das que já foram lidas, as respostas de cada um. Sai igual para todos, menos `offers`, que só quem está perguntando recebe.
  - Bots: perguntam com uma pronta e respondem com uma lista neutra da própria pergunta (ou geral, se ela foi escrita na hora). A lista não olha o cartão.
- **Três, dois, um!:** o gesto acontece na sala, de verdade. O app entrega a ordem em segredo, conduz a contagem e só então lê a ordem em voz alta. Ele nunca registra nem pergunta o que uma pessoa fez.
  - Ordem: é de apontar, de careta ou de dedos (`kind`). O tipo é público desde o começo de `order`, com o mesmo destaque para todos. A tripulação lê a ordem inteira, e o impostor lê uma frase do mesmo tamanho que só diz o tipo. São `gestures` ordens por rodada (1 a 5, padrão 3), com o mesmo impostor. Os três tipos saem antes de um repetir, e nunca dois iguais seguidos, a não ser que o pacote já não tenha ordem nova de outro tipo.
  - Contagem: `count` é uma fase só, igual em todas as telas pelo relógio do servidor. Os instantes estão em `COUNT`, no `orders.ts`: três, dois, um, já, a ordem e o fim. O "pronto" só conta depois que a ordem foi lida, e a maioria basta para seguir.
  - Sigilo: a ordem só sai do servidor em `COUNT.reveal`, para todos no mesmo instante, em `round.orders.told`. Antes disso o navegador do impostor e o da plateia não têm o texto em campo nenhum.
  - Votação: pode ser chamada a partir da primeira ordem lida, durante `count` e nas `order` seguintes, e os pedidos passam de uma fase para a outra (`keepsCalls`). A ordem que ainda não foi lida nunca aparece, nem no resultado.
  - Bots: no "já!" o servidor sorteia um gesto para cada um, que o boneco mostra. O bot que leu a ordem só tem mais chance de fazer o esperado: qualquer gesto pode sair dos dois lados. Todos levam o mesmo atraso.
  - Não há última chance: quando o impostor é pego, todas as ordens já foram lidas.
- **Chamar votação:** em `speaking` e `discussion`, em `drawing` depois das voltas combinadas, e em `order` e `count` depois da primeira ordem lida. No Sósia, também em `asking`, `answering` e `reveal`, depois da primeira pergunta lida. Maioria absoluta dos humanos elegíveis, ou o host na hora. O pedido pode ser retirado.
- **Voto:** secreto, trocável até o fim. Durante a votação só se sabe quem já votou. Com todos os votos dados, o prazo cai para 3 s. Se alguém sai nesses 3 s, a votação recomeça para todos. Antes disso, só quem tinha votado em quem saiu vota de novo.
- **Empate** (menos na Lanterna)**:** um segundo turno de 20 s só entre os empatados. Novo empate, o impostor escapa. Ninguém votou, escapa também, com texto próprio.
- **Última chance** (Palavra, Desenho, Irmãs, De 0 a 10 e Sósia): impostor pego tem 25 s para dizer a palavra, o tema ou o número. A mesa assiste à digitação, ou à agulha andando na régua. Em palavra e tema, comparação sem acento, caixa, artigo e plural, com tolerância de uma letra em palavras de 6 ou mais.
- **Pontos:** voto em impostor +1 (sempre); impostor pego, +1 para cada tripulante; impostor não pego +3; roubo da palavra +2 ao impostor e a tripulação perde o +1 coletivo; mestre +1 quando ninguém passa de metade dos votos. O placar é a soma dos pontos por rodada, então recomeçar uma rodada não paga duas vezes.
- **Rodada anulada (`void`):** todos os impostores saíram, a tripulação acabou ou sobrou menos gente que o mínimo. Quem só perdeu a conexão continua valendo, a não ser que restem menos de 2 votantes conectados. Sem pontos. Na Lanterna, só anula quando sobra menos de 2 pessoas com vida ou quando não há ninguém conectado.
- **Fim:** depois da última rodada vem o pódio, com prêmios e revanche. A revanche começa quando a maioria dos humanos conectados pede. Ela zera o placar, mantém mesa e ajustes e soma vitórias da noite. Quem venceu e saiu continua no pódio.
- **Conteúdo:** sorteado sem repetir dentro da sala, inclusive entre revanches. São oito tipos: `word`, `question`, `drawing`, `pair`, `scale`, `theme`, `double` e `order`. `double` tem o formato de `pair` e pacotes oficiais próprios, e usa os pacotes de Irmãs escritos pelas pessoas. Os temas têm pacotes oficiais próprios, e os pacotes de palavras escritos pelas pessoas também servem para desenhar. `pair` guarda duas palavras irmãs, cada uma com os seus apelidos, e a cada rodada o servidor sorteia qual delas vai para a mesa, para que conhecer o pacote não ajude. O par conta como usado pela primeira palavra, seja qual for o lado sorteado. `scale` guarda o tema e as duas pontas, e o número é sorteado a cada rodada, fora do pacote. Nos pacotes escritos pelas pessoas, as pontas vêm num texto só, separadas por uma barra ("horrível / perfeita"), são diferentes entre si e têm até 24 letras cada. `order` guarda o resto da frase (até 70 letras) e o tipo, que dá o começo dela: "Aponte para", "Faça cara de" ou "Mostre nos dedos". `theme` guarda o tema e um exemplo para cada letra que ele aceita. É pelos exemplos que se sabe quais letras podem sair, e são eles que os bots respondem.

## Prazos (ms)
intro 3600 · writing 150000 (vencido: par oficial) · deal 40000 · asking 45000 · answering 90000 (45000 no Sósia) · reveal 2600 + 2400 por pessoa que ia responder, inclusive quem saiu (no Sósia, `readingMs`, em `convex/game/quiz.ts`) · runoff 20000 · verdict 1800 + 700 por voto + 2600 de suspense + 4200 de revelação · guess 25000 · order 20000 · count 18000 (três 2000, dois 3000, um 4000, já 5000, ordem lida 10200) · results 45000, ou todos prontos.

Na Lanterna: answering 4500 de roleta + 45000 · duel 4500 + 30000 · runoff 30000 · results 25000.

## API (Convex)
Toda mutação de jogador recebe `{ code, sessionId, ... }` e resolve a pessoa por um único `requirePlayer`. Erros são `ConvexError<string>` em português, prontos para a tela.

- `game/api:view` query `{ code, sessionId }` → `GameView | null`
- `game/api:peek` query `{ code }` → `{ code, status, hostName, modeId, playerCount, maxPlayers, joinable, reason } | null`
- `game/api:sketch` query `{ code, sessionId }` → `{ playerId, turnStartedAt, ink } | null`, o traço em andamento. Fica fora da `view` porque muda várias vezes por segundo
- `game/api:serverTime` mutation → `number`
- `game/lobby:create` `{ sessionId, name, avatarSeed, avatarImageUrl?, modeId? }` → `{ code }`
- `game/lobby:join` `{ code, sessionId, name, avatarSeed, avatarImageUrl?, keepPuppet? }` → `{ code, asSpectator }`. Sem `keepPuppet`, quem chega com o boneco de outra pessoa recebe um livre
- `game/lobby:leave`, `:kick { targetId }`, `:addBot`, `:removeBot { targetId }`, `:setMode { modeId }`, `:updateSettings { patch }`, `:setPack { ref }`, `:updateMe { name, avatarSeed, avatarImageUrl? }`
- `game/match:start`, `:ready { seenAt? }`, `:writeQuestions { main, impostor, impostorId? }`, `:answer { text, seenAt? }`, `:ask { text, seenAt? }` e `:swapQuestions { seenAt? }` (só quem tem a vez em `asking`; `seenAt` é o início da fase que a pessoa tinha na tela, e nestes três o pedido atrasado é ignorado), `:passTurn { clue?, ink?, seenAt? }` (`ink` em `drawing`, obrigatório; `seenAt` é o início da vez que a pessoa tinha na tela, e o pedido é ignorado se ela já passou), `:sketch { ink, seenAt? }` (o traço enquanto a mão anda; vazio apaga; ignorado fora da vez), `:toggleCallVote { seenAt? }`, `:vote { targetId, seenAt? }` (nestes três, `seenAt` é o início da fase que a pessoa tinha na tela, e o toque atrasado é ignorado), `:guess { text }` (em De 0 a 10, só `"0"` a `"10"`), `:guessDraft { text }`, `:note { text }`, `:hostSkip { seenAt? }` (adianta qualquer fase; em `speaking` e `drawing`, só a vez atual; `seenAt` é o início da fase ou da vez que o host tinha na tela, e o pedido é ignorado se ela já passou), `:restartRound`, `:rematch`, `:backToLobby`
- `game/social:send { kind: "text" | "emoji" | "throw", text, targetId? }`, `:recent` query `{ code, sessionId }`, `:setTyping { typing }`, `:typing` query
- `game/presence:beat { code, sessionId }` a cada 15 s, ausente após 40 s

Tabelas novas: `gameRooms`, `gamePlayers`, `gameRounds`, `roundSeats` (papel e segredo por jogador e rodada), `submissions` (confirmação, resposta, pista, traço, voto, palpite), `sketches` (o traço em andamento, uma linha por sala), `matchPacks` (cópia do pacote próprio usado na partida), `presence`, `stageEvents`, `typing`. As antigas ficam no schema, marcadas como legado, para a publicação não falhar com dados de produção.

## Cliente
```
src/stage/     cenário, luz, cortina, bonecos, partículas, elenco (cast.ts)
src/director/  fase → luz, trilha, efeito e locutor (cues.ts); serverNow()
src/ui/        botões, cartões, campos, diálogos, chave, contador
src/game/      GameProvider (uma consulta), registro de fases e telas
src/app/       rotas finas
```
- Tela só usa `useGame()`. Nenhuma tela chama `useQuery` de partida por conta própria. A exceção é o traço ao vivo, em `game/api:sketch`.
- Movimento ocioso em CSS (`transform`, `opacity`). `motion` só para entrada, saída, layout e momentos-chave, sempre com `m` de `motion/react-m`.
- Proibido: `backdrop-filter`, `filter: blur` animado, relógio em estado React fora do componente folha, texto sem acento, ícone buscado na rede.
- Alvo de toque mínimo 44 px, campo com fonte de 16 px ou mais, foco visível, `aria-live` nas mudanças de fase, movimento reduzido respeitado.
- Telas de 360x640 a 1920x1080 sem rolagem nos momentos-chave.

## Momentos-chave
1. **Abertura da rodada:** cortina fecha, placa com o número da rodada, cortina abre.
2. **Papel:** envelope idêntico para todos. Segurar abre, soltar fecha. Mesmo gesto, tempo, som e vibração para tripulante e impostor. Só sob o dedo a luz fica verde.
3. **Sua vez:** o boneco vai para o foco, os outros escurecem. Tomate e aplauso da plateia.
4. **Voto:** luz de suspense, cédulas de papel, cada voto cai na urna sem dizer em quem.
5. **Veredito:** cédulas abertas uma a uma. Silêncio. "Fulano era..." Todas as luzes caem. Verde sobe se era, âmbar volta se não era.
6. **Última chance:** a mesa vê o impostor digitar letra por letra, ou hesitar de número em número na régua.
7. **Pódio:** 3º, 2º, 1º, papel picado, prêmios, revanche.
