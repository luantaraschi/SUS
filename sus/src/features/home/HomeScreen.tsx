"use client";

import { useMutation } from "convex/react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { LOBBY_CUE } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { AccountButton } from "@/features/account/AccountButton";
import { Footer } from "@/features/account/Footer";
import { errorText } from "@/game/GameProvider";
import { MuteButton } from "@/features/settings/MuteButton";
import { cn } from "@/lib/cn";
import { useSessionId } from "@/lib/useSessionId";
import { buzz } from "@/stage";
import { NamePlate } from "../identity/NamePlate";
import { PuppetPicker } from "../identity/PuppetPicker";
import { Speech } from "../identity/Speech";
import { useEntrance } from "../identity/useEntrance";
import { usePlayerIdentity } from "../identity/usePlayerIdentity";
import { CodeField } from "./CodeField";
import css from "./home.module.css";
import { Logo } from "./Logo";
import { faceOf, MainAction } from "./MainAction";
import { useRoomPeek } from "./useRoomPeek";

const HowToPlay = dynamic(() => import("./HowToPlay").then((mod) => mod.HowToPlay), { ssr: false });

/** If the next page never comes, do not leave anybody behind the curtain. */
const STUCK_MS = 6000;

export function HomeScreen() {
  useDirector(LOBBY_CUE, "home", null);
  const router = useRouter();
  const sessionId = useSessionId();
  const me = usePlayerIdentity();
  const entrance = useEntrance();
  const createRoom = useMutation(api.game.lobby.create);
  const joinRoom = useMutation(api.game.lobby.join);

  const [code, setCode] = useState("");
  const [typed, setTyped] = useState(false);
  const [talking, setTalking] = useState(false);
  const [complaint, setComplaint] = useState<{ text: string; about: "name" | "door" } | null>(null);
  // How many times the puppet has spoken up. Zero is the opening line.
  const [lines, setLines] = useState(0);
  const [pending, setPending] = useState(false);
  const [help, setHelp] = useState({ open: false, used: false });
  const busy = useRef(false);
  const nameField = useRef<HTMLInputElement>(null);
  const speechId = useId();

  const peek = useRoomPeek(code);
  const face = faceOf(code, peek);
  const mood = peek.state === "none" ? "bad" : peek.state === "found" ? (peek.room.joinable ? "good" : "bad") : "plain";

  useEffect(() => {
    if (mood === "plain") return;
    playSfx(mood === "good" ? "ready" : "error");
    buzz(mood === "good" ? 18 : [30, 50, 30]);
  }, [mood, code]);
  const knownCode = mood === "good" ? code : null;
  useEffect(() => {
    if (knownCode) router.prefetch(`/room/${knownCode}`);
  }, [knownCode, router]);

  const complain = (text: string, about: "name" | "door") => {
    setComplaint({ text, about });
    setLines((count) => count + 1);
    playSfx("error");
    if (about === "name") nameField.current?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // React events cross portals: a form in one of the footer's sheets ends up here too.
    if (event.target !== event.currentTarget) return;
    if (!face.go || !sessionId || busy.current) return;
    if (!me.profile.name) return complain("Peraí, qual é o seu nome?", "name");
    busy.current = true;
    setPending(true);
    setComplaint(null);
    try {
      const args = { sessionId, ...me.profile };
      const room = code ? await joinRoom({ code, ...args }) : await createRoom(args);
      router.prefetch(`/room/${room.code}`);
      buzz(24);
      (document.activeElement as HTMLElement | null)?.blur();
      await entrance.close();
      router.push(`/room/${room.code}`);
      setTimeout(() => {
        entrance.open();
        busy.current = false;
        setPending(false);
      }, STUCK_MS);
    } catch (error) {
      const text = errorText(error);
      busy.current = false;
      setPending(false);
      complain(text, /nome/i.test(text) ? "name" : "door");
    }
  };

  return (
    <main className="relative flex min-h-dvh flex-col overflow-clip">
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
        <MuteButton />
        <AccountButton />
      </div>

      <h1 className="pointer-events-none relative z-10 mx-auto w-[min(58vw,15.5rem,28dvh)] pt-[min(1.5rem,2.6dvh)] short:hidden sm:w-80 lg:w-[min(36rem,45dvh)] lg:pt-8">
        <Logo />
      </h1>

      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="relative z-2 flex min-h-36 flex-1 flex-col justify-end pt-3">
          <Speech
            key={`${lines}-${complaint !== null}`}
            id={speechId}
            alert={complaint !== null}
            late={lines ? undefined : "1.35s"}
            className={cn(
              "z-10 mx-auto mt-auto max-w-[min(20.5rem,calc(100%-1.5rem))] [@media(max-height:43rem)]:py-1.5 lg:max-w-[min(21rem,28vw)] 2xl:max-w-[28rem]",
              !complaint && "short:hidden",
            )}
          >
            {complaint ? (
              <p className="text-lg font-semibold leading-snug lg:text-xl 2xl:text-2xl">{complaint.text}</p>
            ) : (
              <>
                <p className="text-lg font-semibold leading-snug lg:text-xl 2xl:text-2xl">
                  Todo mundo aqui sabe a palavra. Menos um, que está fingindo.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSfx("tap");
                    setHelp({ open: true, used: true });
                  }}
                  className="-mb-2.5 inline-flex min-h-11 items-center px-3 text-base font-bold text-tomato-deep underline decoration-2 underline-offset-4 active:translate-y-px"
                >
                  Como joga?
                </button>
              </>
            )}
          </Speech>
          <PuppetPicker
            value={me.puppet}
            photoUrl={me.photoUrl}
            onChange={(puppet) => {
              me.setPuppet(puppet);
              if (complaint) setComplaint(null);
            }}
            talking={talking}
            className="h-auto max-h-[calc(min(74vw,34rem)+2.25rem)] min-h-0 flex-1 sm:h-auto lg:max-h-none"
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
          <div className="mx-auto flex max-w-96 flex-col gap-4 px-4 pt-7 sm:max-w-md md:max-w-3xl md:flex-row md:items-center md:justify-center md:gap-10 md:pt-9">
            <div className="md:w-88 2xl:w-104">
              <MainAction face={face} pending={pending} flips={typed} />
            </div>
            <CodeField
              code={code}
              mood={mood}
              describedBy="door"
              onChange={(next) => {
                setCode(next);
                setTyped(true);
                if (complaint?.about === "door") setComplaint(null);
              }}
            />
          </div>
          <p id="door" aria-live="polite" className="sr-only">
            {code ? [face.text, face.note].filter(Boolean).join(". ") : "Quatro letras. Colar o convite também vale."}
          </p>
          <div className="short:hidden">
            <Footer />
          </div>
          <div className="hidden h-4 short:block" />
        </div>
      </form>

      {help.used ? <HowToPlay open={help.open} onOpenChange={(open) => setHelp((now) => ({ ...now, open }))} /> : null}
    </main>
  );
}
