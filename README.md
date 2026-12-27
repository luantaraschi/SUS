# SUS

A real-time social deduction party game, in Brazilian Portuguese. Everyone in
the room gets a secret, one player gets a different one, and the table has to
work out who is lying by talking, accusing and voting from their phones.

The game is staged as a TV variety show with a cast of felt puppets: a
caramelo dog, a coxinha, a gas canister, a flip-flop and twelve more.

[Play it](https://sus-wine.vercel.app/) · [Case study](https://luantaraschi.dev/en/projeto-sus.html)

![The verdict: a puppet caught in green light, with the line "Maria Eduarda era o SUS!"](docs/sus.webp)

## How it plays

The host opens a room and shares a four letter code, a link or a QR code.
Nobody needs an account. Rooms hold 3 to 12 people, and bots can fill empty
seats.

**Palavra (word).** Everyone gets the same word. The impostor gets a loose
hint, or nothing, and has to blend in while each person gives a clue. If caught,
they have one last chance to steal the round by guessing the word.

**Pergunta (question).** Everyone answers the same question except the
impostor, whose question is close enough to make the answer plausible.

**Mestre (master).** One player writes both questions. The impostor doesn't know
they are the impostor and finds out with everybody else.

**Desenho (draw).** The table shares one sheet of paper and one theme. Each
person adds a single stroke per turn, live on every screen, and the crayon runs
dry before anyone can draw the whole thing. The impostor has no idea what the
picture is and has to add to it anyway. A caught impostor can still steal the
round by naming the theme.

**Irmãs (sister words).** Everyone gets a word, and one person gets its sister:
beach and swimming pool, vampire and werewolf. The table knows somebody's card is
different and nobody knows whose, not even the player holding it. Clues go
around, suspicion follows, and the impostor finds out at the verdict with
everybody else. If caught, they get one guess at the table's word.

**De 0 a 10 (scale).** Everybody sees the same scale, say food from horrible to
perfect, and everybody but the impostor gets a secret number on it. Each person
gives an example worth that much: for a 7, a bus station coxinha. The impostor
has a stretch of five numbers to go on, or nothing, and the table argues over
whose example is off. A caught impostor steals the round by naming the exact
number.

**Lanterna (letter).** The odd one out, with no impostor and no points. A reel
stops on a letter and a theme comes with it: best athlete in the world, with a P.
Everybody writes an answer, defends it, and the table votes for the worst, which
costs a life. Ties go to a duel with a new letter. Whoever runs out of lives
joins the jury and keeps voting until one person is left with the lights on.

**Cidade dorme (city).** Werewolf with cardboard houses, for 5 to 12. Killers, one
angel, one detective and citizens. At night everybody taps a house, whatever
they are, so no phone looks different. In the morning the paper tells who
vanished, and by day the table votes somebody out, or nobody. What people were
only comes out at the end. Until then the ones who left are ghosts: they see
every role, talk among themselves and haunt the stage, with no way to pass on
what they know.

**Sósia (double).** Everyone gets a name, and one person gets its double: one
footballer and his eternal rival, coffee and tea. People take turns asking the
whole table a question, typed or picked from a ready-made pile, and everybody
answers for the name on their own card. Nobody knows whether the odd one out is
them, the impostor included. If caught, they get one guess at the table's name.

**Três, dois, um! (three).** For people who can see each other. Everybody reads
the same order in secret, like "make the face of someone who just saw the bill",
except the impostor, who only knows it is a face, a finger to point or a number
to show. The phones count down together, the whole table does it at once, and
only then the order is read out. After a few of those, the table votes.

![Drawing mode: my turn, watching a live stroke, the ballot and the result](docs/desenho.webp)

A match has 1 to 10 rounds, or as many as it takes in Lanterna, and ends on a
podium with awards and a rematch.

## Architecture

```
Next.js 16 client (React 19)
   |  one reactive query per player, mutations for every move
   v
Convex backend
   |
   +-- game/machine.ts ... phases, deadlines, advancing; knows no mode by name
   +-- game/modes/ ....... one file per mode: its phases, secrets and scoring
   +-- game/view.ts ...... builds what one specific player may see
   +-- game/lobby.ts ..... rooms, seats, bots, settings
   +-- game/match.ts ..... every move a player can make
```

On the client, `src/stage` is a set that never unmounts. Phases change the
lights, camera, curtain and puppet positions through `src/director`, which also
runs the score, the effects and the announcer.

## Engineering highlights

### The client is never sent the answer

Every player looks at the same database through a device they control, with
devtools one keystroke away. The browser subscribes to a single query,
[`game/api:view`](sus/convex/game/view.ts), and the server builds the reply
field by field for that player and that phase. Documents are never spread into
it, so a new column stays private until somebody decides to publish it.

Some leaks are less obvious than an `impostorId` in the payload, and each of
these has a test:

- The impostor's clue is never rejected for containing the word. A rejection
  would tell them they had guessed it.
- Candidates in a runoff are listed in seat order. Tally order would reveal who
  the first voter picked.
- During the verdict the ballots arrive early, since each screen opens them on
  its own timeline. Whether the accused was the impostor doesn't: it leaves
  the server only at the moment the table finds out.
- In master mode the impostor's own view says `crew`, and the real question is
  withheld from them during the debate, since comparing the two would give
  the game away.
- In sister words a written clue is checked against the speaker's own card, for
  everybody. Checking it against the table's word would tell the impostor that
  theirs is another one.
- In the scale mode a clue that is only a number is refused for everybody, with
  the same words. An example that contains the number is refused for the crew
  only. An impostor who stumbles on it hears nothing, since a refusal would
  confirm the number.
- In three, two, one the order leaves the server when the countdown is over, not
  before with a time to show it. Until then the impostor's browser has only the
  kind of gesture, which everybody can see.
- Any well-formed stroke is accepted, however odd. The live one travels in a
  query of its own, which says who is drawing and nothing about their role.

### Nothing gets stuck

Every phase and every turn has a deadline scheduled on the server, tagged with
the step it belongs to. If the table has already moved on, the job does nothing.
`maybeAdvance` runs after each action, departure, disconnection and deadline, and
is safe to run repeatedly. If the host disappears, somebody else becomes host.

### Everyone sees the reveal together

Suspense runs on the server's clock. Each ballot, pause and light change is
computed from the time the phase started, so a player who reloads halfway
through the verdict lands on the same beat as the rest of the table.

### Modes are data

The engine reads a `ModeDefinition` and never compares mode ids. A
[test](sus/convex/game/__tests__/fourthMode.test.ts) registers an invented
mode and plays it to the podium without touching the engine. The steps for
a real one are in [`docs/remake/novo-modo.md`](docs/remake/novo-modo.md)
(Portuguese).

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 16, React 19, Tailwind 4, Base UI |
| Motion | CSS for idle movement, Motion for entrances and layout |
| Sound | Web Audio, with a small engine in `src/director/audio` |
| Backend | Convex: database, queries, mutations and scheduled jobs |
| Auth | `@convex-dev/auth`, optional. Guests play with a session id |
| Tests | Vitest, `convex-test`, Playwright |

## Running locally

The app is in [`sus/`](sus/).

```bash
cd sus
npm install
npx convex dev     # first run sets up a dev deployment and writes .env.local
npm run dev        # in a second terminal
```

Without a Convex account, `CONVEX_AGENT_MODE=anonymous npx convex dev` runs a
backend on your machine only. Accounts, photos and custom packs also need the
auth variables listed in [`sus/DEPLOYMENT.md`](sus/DEPLOYMENT.md).

## Tests

```bash
npm run typecheck
npm run lint
npm test                 # engine, view, content and client logic
npm run e2e -- word 1    # word, question, master, draw, sister, scale, letter, city, double or three, and the number of rounds
```

The engine tests cover whole matches, people leaving at every phase and
hostile clients. The end-to-end script opens four Chrome windows and plays a
match against the dev server. In word, draw and sister modes it also reads what
the impostor's browser received and fails if the secret is there before the
results. In sister mode it fails too if anything sent before the verdict tells
the impostor apart, or if the sister word reaches the rest of the table. In
scale mode the secret is a digit, which shows up everywhere, so it checks field
by field where the number is allowed to be. It also plays the last chance on the
number picker. In letter mode it plays a duel, a blank sheet and two jurors, and
fails if anybody receives an answer before the table reads them all. In city mode
two bots join, and it fails if a living browser receives any role but its own, a
word the ghosts said, or a night screen that differs from the others. In three,
two, one it times when each order reached the impostor's browser, which can't be
before the countdown is over.

There is no CI workflow.

## Known limitations

- There is no password recovery.
- Google login, photo upload and custom packs have no automated end-to-end
  test, since they depend on real credentials.
- The interface exists only in Portuguese.

The prompts in [`prompts/`](prompts/) belong to the first version of the game and
are kept as history.

## License

Personal project. All rights reserved. Sound credits are in
[`sus/public/audio/CREDITOS.md`](sus/public/audio/CREDITOS.md).
