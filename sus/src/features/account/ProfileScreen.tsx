"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { NamePlate } from "@/features/identity/NamePlate";
import { PHOTO, PuppetPicker } from "@/features/identity/PuppetPicker";
import { SoundSettings } from "@/features/settings/SoundSettings";
import { errorText } from "@/game/GameProvider";
import { Button } from "@/ui";
import { toast } from "@/ui/toast";
import { BackLink } from "./BackLink";
import { Footer } from "./Footer";
import { MatchHistory } from "./MatchHistory";
import { PHOTO_TYPES, readPhoto, type PhotoSource } from "./PhotoCropper";
import { useAccount, type Photo } from "./useAccount";

const SignInSheet = dynamic(() => import("./SignInSheet").then((mod) => mod.SignInSheet), { ssr: false });
const PhotoCropper = dynamic(() => import("./PhotoCropper").then((mod) => mod.PhotoCropper), { ssr: false });

const SAVE_AFTER_MS = 700;

type Draft = { owner: string; name?: string; puppet?: string };
type SaveState = "idle" | "saving" | "saved" | "failed";

/** The dressing room: who you are on stage, and what you did up there. */
export function ProfileScreen() {
  const account = useAccount();
  const isMember = account.status === "member";
  const owner = account.email ?? account.status;

  const [draft, setDraft] = useState<Draft>({ owner });
  const mine = draft.owner === owner ? draft : { owner };
  // Going back to a puppet makes the server forget the photo. Hold on to it so
  // the person can change their mind before leaving.
  const [kept, setKept] = useState<Photo | null>(null);
  if (account.photo && account.photo.url !== kept?.url) setKept(account.photo);
  const photo = isMember ? (kept ?? account.googlePhoto) : null;

  const name = mine.name ?? account.name;
  const puppet = mine.puppet ?? (account.photo ? PHOTO : account.avatarSeed);
  const [talking, setTalking] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  const flush = useCallback(() => {
    const waiting = pending.current;
    if (!waiting) return;
    clearTimeout(waiting.timer);
    pending.current = null;
    waiting.run();
  }, []);
  useEffect(() => flush, [flush]);

  const change = (patch: { name?: string; puppet?: string }) => {
    const next = { name, puppet, ...patch };
    setDraft({ owner, ...next });
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
    const cleanName = next.name.trim().replace(/\s+/g, " ");
    if (isMember && !cleanName) return setSaveState("idle");
    const run = () => {
      setSaveState("saving");
      account
        .save({
          name: cleanName,
          avatarSeed: next.puppet === PHOTO ? account.avatarSeed : next.puppet,
          photo: next.puppet === PHOTO ? photo : null,
        })
        .then(() => setSaveState("saved"))
        .catch((error: unknown) => {
          setSaveState("failed");
          toast(errorText(error), "error");
        });
    };
    if (!isMember) return run();
    pending.current = { run, timer: setTimeout(flush, SAVE_AFTER_MS) };
  };

  const nameMissing = isMember && !name.trim();

  return (
    <main className="lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,40rem)]">
      <section aria-label="Seu boneco" className="relative z-1 flex h-[min(56dvh,30rem)] flex-col overflow-x-clip pt-[max(0.75rem,env(safe-area-inset-top))] short:h-dvh lg:h-dvh lg:pt-6">
        <div className="relative z-1 px-4 lg:px-8">
          <BackLink />
        </div>
        <PuppetPicker
          value={puppet}
          onChange={(next) => change({ puppet: next })}
          photoUrl={photo?.url}
          talking={talking}
          className="h-auto min-h-0 flex-1 sm:h-auto lg:pb-[6dvh]"
          plaque={
            <NamePlate
              value={name}
              onChange={(next) => change({ name: next })}
              onTalk={setTalking}
              invalid={nameMissing}
              describedBy="nome-aviso"
            />
          }
        />
      </section>

      <div className="no-scrollbar relative bg-ink/94 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-9 lg:h-dvh lg:overflow-y-auto lg:px-10 lg:pt-10">
        <div className="mx-auto flex max-w-2xl flex-col gap-10">
          <div>
            <h1 className="display text-5xl lg:text-7xl">Seu camarim</h1>
            <p id="nome-aviso" aria-live="polite" className="mt-2 text-lg text-sand">
              {nameMissing ? (
                <span className="font-semibold text-blush">Boneco sem nome não sobe no palco.</span>
              ) : saveState === "failed" ? (
                <span className="font-semibold text-blush">Não salvou. Mude alguma coisa para tentar de novo.</span>
              ) : saveState === "saving" ? (
                "Salvando"
              ) : isMember ? (
                saveState === "saved" ? "Salvo na sua conta." : "O que você muda aqui fica salvo na conta."
              ) : saveState === "saved" ? (
                "Salvo neste aparelho."
              ) : (
                "O que você muda aqui fica salvo neste aparelho."
              )}
            </p>
            <PhotoButtons
              isMember={isMember}
              hasPhoto={photo !== null}
              onUploaded={async (storageId) => {
                const cleanName = name.trim().replace(/\s+/g, " ") || account.name;
                await account.save({ name: cleanName, avatarSeed: account.avatarSeed, photo: { url: "", storageId } });
                setKept(null);
                setDraft({ owner, name });
                setSaveState("saved");
              }}
            />
          </div>

          <MatchHistory />
          <PacksDoor />

          <section aria-labelledby="som">
            <h2 id="som" className="display mb-3 text-3xl">
              Som
            </h2>
            <SoundSettings />
          </section>

          <AccountSection account={account} onBeforeSignOut={flush} />
          <Footer className="px-0 sm:px-0" />
        </div>
      </div>
    </main>
  );
}

function PhotoButtons({
  isMember,
  hasPhoto,
  onUploaded,
}: {
  isMember: boolean;
  hasPhoto: boolean;
  onUploaded: (storageId: Id<"_storage">) => Promise<void>;
}) {
  const generateUploadUrl = useMutation(api.profiles.generateUploadUrl);
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!source) return;
    return () => URL.revokeObjectURL(source.url);
  }, [source]);

  if (!isMember) return null;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setSource(await readPhoto(file));
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const upload = async (photo: Blob): Promise<string | null> => {
    try {
      const url = await generateUploadUrl({});
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": photo.type }, body: photo });
      if (!response.ok) throw new Error(`upload ${response.status}`);
      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      await onUploaded(storageId);
      toast("Foto recortada e colada no palito.");
      return null;
    } catch (problem) {
      return errorText(problem);
    }
  };

  return (
    <div className="mt-4 flex flex-col items-start gap-2">
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = ""; // picking the same file twice still counts
        }}
      />
      <Button tone="dark" size="sm" onClick={() => input.current?.click()}>
        {hasPhoto ? "Trocar a foto" : "Usar uma foto sua"}
      </Button>
      {error ? (
        <p role="alert" className="text-base font-semibold text-blush">
          {error}
        </p>
      ) : null}
      {source ? <PhotoCropper source={source} onClose={() => setSource(null)} onUse={upload} /> : null}
    </div>
  );
}

function PacksDoor() {
  return (
    <Link href="/profile/packs" className="group -mx-2 flex items-center gap-4 rounded-felt px-2 py-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
      <img
        src="/art/props/modo-palavra.webp"
        alt=""
        width={96}
        height={96}
        className="size-24 shrink-0 origin-top object-contain transition-transform duration-500 ease-pop group-hover:rotate-6"
      />
      <span>
        <span className="display block text-3xl group-hover:text-tungsten">Seus pacotes</span>
        <span className="mt-1 block text-lg leading-snug text-sand">
          Palavras e perguntas que só a sua turma entende. Cole uma lista e pronto.
        </span>
      </span>
    </Link>
  );
}

function AccountSection({ account, onBeforeSignOut }: { account: ReturnType<typeof useAccount>; onBeforeSignOut: () => void }) {
  const { signOut } = useAuthActions();
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [leaving, setLeaving] = useState(false);

  if (account.status === "loading") return null;
  if (account.status === "member") {
    return (
      <section aria-labelledby="conta" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="conta" className="display text-3xl">
            Conta
          </h2>
          {account.email ? <p className="truncate text-lg text-sand">{account.email}</p> : null}
        </div>
        <Button
          tone="dark"
          size="sm"
          pending={leaving}
          onClick={async () => {
            onBeforeSignOut();
            setLeaving(true);
            try {
              await signOut();
              toast("Você saiu. Nome e boneco continuam neste aparelho.");
            } catch {
              toast("Não deu para sair agora. Tente de novo.", "error");
            } finally {
              setLeaving(false);
            }
          }}
        >
          Sair da conta
        </Button>
      </section>
    );
  }
  return (
    <section aria-labelledby="conta">
      <h2 id="conta" className="display text-3xl">
        Conta
      </h2>
      <p className="mb-4 mt-2 max-w-md text-lg text-sand">
        Jogar não pede cadastro. Com conta, seus pacotes, sua foto e seu histórico aparecem em qualquer aparelho.
      </p>
      <Button
        tone="tungsten"
        onClick={() => {
          setTouched(true);
          setOpen(true);
        }}
      >
        Entrar ou criar conta
      </Button>
      {touched ? <SignInSheet open={open} onOpenChange={setOpen} /> : null}
    </section>
  );
}
