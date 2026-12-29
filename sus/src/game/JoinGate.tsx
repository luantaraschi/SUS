"use client";

import { useMutation } from "convex/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { freeCastId } from "../../convex/game/cast";
import { playSfx } from "@/director/audio";
import { LOBBY_CUE } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { NamePlate } from "@/features/identity/NamePlate";
import { PHOTO, PuppetPicker } from "@/features/identity/PuppetPicker";
import { Speech } from "@/features/identity/Speech";
import { useEntrance } from "@/features/identity/useEntrance";
import { usePlayerIdentity } from "@/features/identity/usePlayerIdentity";
import css from "@/features/home/home.module.css";
import { cn } from "@/lib/cn";
import { buzz, Puppet } from "@/stage";
import { Button, ButtonLink } from "@/ui";
import { errorText, useGameState } from "./GameProvider";
import { modeInfo } from "./modes";

/** "Bia", "Bia e Caio", "Bia, Caio e mais 4". */
function listNames(names: string[]) {
  if (names.length < 3) return names.join(" e ");
  if (names.length === 3) return `${names[0]}, ${names[1]} e ${names[2]}`;
  return `${names[0]}, ${names[1]} e mais ${names.length - 2}`;
}

const sameName = (a: string, b: string) =>
  a.localeCompare(b, "pt-BR", { sensitivity: "base", ignorePunctuation: true }) === 0;

/** Whoever opens the invite link meets the table first, then picks a puppet. */
export function JoinGate() {
  useDirector(LOBBY_CUE, "gate", null);
  const { code, sessionId, view } = useGameState();
  const me = usePlayerIdentity();
  const entrance = useEntrance();
  const join = useMutation(api.game.lobby.join);
  const [talking, setTalking] = useState(false);
  const [pending, setPending] = useState(false);
  const [complaint, setComplaint] = useState<{ text: string; about: "name" | "door" } | null>(null);
  // How many times the puppet has spoken up. Zero is the opening line.
  const [lines, setLines] = useState(0);
  // Two identical puppets are hard to accuse, so the door offers a free one.
  // Whoever picks by hand gets what they picked, twin or not.
  const [picked, setPicked] = useState(false);
  const busy = useRef(false);
  const nameField = useRef<HTMLInputElement>(null);
  const speechId = useId();

  if (!view) return null;
  const { room, players } = view;
  const seated = players.filter((player) => !player.isSpectator);
  const host = players.find((player) => player.isHost);
  // A big table stands in two lines, the later half in front.
  const half = seated.length > 5 ? Math.floor(seated.length / 2) : 0;
  const benches = half ? [seated.slice(0, half), seated.slice(half)] : [seated];
  const running = room.status !== "lobby";
  const usesPhoto = me.puppet === PHOTO && me.photoUrl !== null;
  const drawn = players.filter((player) => !player.avatar.imageUrl).map((player) => player.avatar.seed);
  const puppet = picked || usesPhoto ? me.puppet : freeCastId(me.profile.avatarSeed, drawn);
  const isFull = !running && seated.length >= room.settings.maxPlayers && !seated.some((player) => player.isBot);

  const complain = (text: string, about: "name" | "door") => {
    setComplaint({ text, about });
    setLines((count) => count + 1);
    playSfx("error");
    if (about === "name") nameField.current?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!sessionId || busy.current || isFull) return;
    const { name } = me.profile;
    if (!name) return complain("Peraí, qual é o seu nome?", "name");
    // Asked here first, so the curtain does not close for nothing.
    const twin = players.find((player) => sameName(player.name, name));
    if (twin) return complain(`Já tem ${twin.name} nessa mesa. Põe um apelido.`, "name");
    busy.current = true;
    setPending(true);
    setComplaint(null);
    buzz(24);
    (document.activeElement as HTMLElement | null)?.blur();
    await entrance.close();
    try {
      // The room query turns this screen into the lobby, which opens the curtain.
      await join({ code, sessionId, ...me.profile, ...(usesPhoto ? {} : { avatarSeed: puppet }), keepPuppet: picked });
      playSfx("join");
    } catch (error) {
      const text = errorText(error);
      entrance.open();
      busy.current = false;
      setPending(false);
      complain(text, /nome/i.test(text) ? "name" : "door");
    }
  };

  return (
    <main className="relative flex min-h-dvh flex-col overflow-clip">
      <header className="relative z-10 mx-auto w-[min(92vw,30rem)] shrink-0 pt-[min(4.2rem,9dvh)] short:hidden sm:w-[34rem] sm:pt-24 lg:pt-[min(7rem,13dvh)]">
        <div className={css.drop}>
          <div className={cn("relative", css.sway)}>
            <Ropes />
            <div aria-hidden className="relative [clip-path:inset(-40%_-10%_0)]">
              {benches.map((bench, row) => (
                <ul
                  key={row}
                  className={cn("mx-auto flex max-w-[86%] justify-center", row < benches.length - 1 && "-mb-[7%] brightness-70")}
                >
                  {bench.map((player) => (
                    <li key={player.id} className="-mb-[3%] w-[19%] max-w-18 sm:max-w-22">
                      <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} sizes="88px" />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
            <div className="felt felt-velvet relative px-6 py-4 pr-28 text-left sm:px-8 sm:pr-36">
              <h1 className={cn("display display-shadow wrap-anywhere", (host?.name.length ?? 0) > 9 ? "text-[1.7rem] sm:text-4xl" : "text-[2rem] sm:text-5xl")}>
                {host ? `Mesa de ${host.name}` : `Sala ${room.code}`}
              </h1>
              <p className="mt-1.5 text-base font-semibold sm:text-lg">
                Modo {modeInfo(room.modeId).name}
                {host ? (
                  <>
                    , sala <span className="font-bold tracking-wide">{room.code}</span>
                  </>
                ) : null}
              </p>
              <p className="text-base text-paper/90 sm:text-lg">
                {seated.length > 0 ? `${listNames(seated.map((player) => player.name))} em cena` : "Ninguém em cena ainda"}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
              <img
                src={modeInfo(room.modeId).art}
                alt=""
                width={512}
                height={512}
                className="absolute -right-2 -top-3 w-25 origin-top rotate-6 drop-shadow-[0_0.4rem_0.5rem_rgb(10_4_6/0.5)] sm:right-0 sm:w-34"
              />
            </div>
          </div>
        </div>
      </header>

      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="relative z-2 flex min-h-40 flex-1 flex-col justify-end pt-3">
          {complaint || running ? (
            <Speech
              key={`${lines}-${complaint !== null}`}
              id={speechId}
              alert={complaint !== null}
              late={lines ? undefined : "1.35s"}
              aside="xl"
              className="z-10 mx-auto mt-auto max-w-[min(20.5rem,calc(100%-1.5rem))] xl:bottom-[24%] xl:max-w-[min(20rem,28vw)] 2xl:max-w-96"
            >
              <p className="text-lg font-semibold leading-snug lg:text-xl 2xl:text-2xl">
                {complaint?.text ??
                  (room.status === "finished"
                    ? "Essa partida acabou agora. Entra que a próxima já vem."
                    : "A partida já começou. Assista desta vez e jogue na próxima rodada.")}
              </p>
            </Speech>
          ) : null}
          <PuppetPicker
            value={puppet}
            photoUrl={me.photoUrl}
            onChange={(next) => {
              setPicked(true);
              me.setPuppet(next);
            }}
            talking={talking}
            className="h-auto max-h-[calc(min(74vw,34rem)+2.25rem)] min-h-0 flex-1 sm:h-auto xl:max-h-none"
            plaque={
              <NamePlate
                ref={nameField}
                value={me.name}
                onChange={(name) => {
                  me.setName(name);
                  if (complaint?.about === "name") setComplaint(null);
                }}
                onTalk={setTalking}
                invalid={complaint?.about === "name"}
                nudge={complaint?.about === "name" ? lines : 0}
                describedBy={complaint ? speechId : undefined}
              />
            }
          />
        </div>

        <div className={cn("relative z-1", css.skirt)}>
          <div className="mx-auto max-w-md px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 sm:pb-10">
            {isFull ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <p className="text-lg font-semibold" role="status">
                  Mesa cheia, {seated.length} de {room.settings.maxPlayers}. Se alguém sair, a porta abre sozinha.
                </p>
                <ButtonLink href="/" tone="tungsten" className="w-full">
                  Abrir outra mesa
                </ButtonLink>
              </div>
            ) : (
              <Button type="submit" size="lg" pending={pending} disabled={!sessionId} className="w-full">
                {running ? "Entrar na plateia" : "Entrar em cena"}
              </Button>
            )}
          </div>
        </div>
      </form>
    </main>
  );
}

/** Two strands from the top of the screen down to the board. */
function Ropes() {
  return (
    <span aria-hidden className="absolute inset-x-[7%] bottom-10 flex h-[60vh] justify-between">
      {[0, 1].map((side) => (
        <span
          key={side}
          className="w-1.25 rounded-full bg-[repeating-linear-gradient(160deg,#b98a52_0_3px,#7d5630_3px_5px)] shadow-[0.15rem_0_0.3rem_rgb(10_4_6/0.5)]"
        />
      ))}
    </span>
  );
}
