"use client";

import { Popover } from "@base-ui/react/popover";
import { ArrowLeft, MessageCircle, SendHorizontal, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { LIMITS, type PlayerId, type PublicPlayer } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { IconButton, TextField } from "@/ui";
import { REACTIONS } from "./catalog";
import { ReactionArt } from "./FeltIcon";
import { ThrowTray } from "./ThrowTray";
import type { Send } from "./useSocial";

const COUNT_FROM = LIMITS.chatLength - 25;
/** Keeps the phone keyboard up: the field must not lose focus to a button. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/** The line for text. Shared by the panel and the history sheet. */
export function TalkLine({ draft, onDraft, send, setTyping, isGhostly, className }: { isGhostly: boolean; draft: string; onDraft: (text: string) => void; send: Send; setTyping: (on: boolean) => void; className?: string }) {
  const ready = draft.trim().length > 0;
  const left = LIMITS.chatLength - draft.length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onDraft("");
    setTyping(false);
    if (!(await send("text", text))) onDraft(text);
  }

  return (
    <form onSubmit={submit} className={cn("flex items-end gap-2.5", className)}>
      <div className="relative min-w-0 flex-1">
        <TextField
          label={isGhostly ? "Mensagem para os fantasmas" : "Mensagem para a mesa"}
          hideLabel
          placeholder={isGhostly ? "Fala do além" : "Fala aí"}
          value={draft}
          maxLength={LIMITS.chatLength}
          autoComplete="off"
          enterKeyHint="send"
          onChange={(event) => {
            onDraft(event.target.value);
            setTyping(event.target.value.trim().length > 0);
          }}
          onBlur={() => setTyping(false)}
          className={cn(draft.length >= COUNT_FROM && "pr-11")}
        />
        {draft.length >= COUNT_FROM ? (
          <span className={cn("absolute bottom-0 right-3 grid h-13 place-items-center text-base font-semibold tabular-nums text-ink/60", left === 0 && "text-tomato-deep")}>
            <span className="sr-only">Restam </span>
            {left}
          </span>
        ) : null}
      </div>
      <IconButton
        type="submit"
        label="Mandar"
        disabled={!ready}
        onMouseDown={keepFocus}
        className="size-13 bg-tomato text-ink shadow-[0_0.2rem_0_var(--color-tomato-deep)] transition-[transform,opacity] duration-200 ease-pop hover:bg-tomato hover:brightness-108 disabled:scale-88"
      >
        <SendHorizontal className="size-6" strokeWidth={2.6} />
      </IconButton>
    </form>
  );
}

/** Six placards. Tap and yours goes up. */
function Reactions({ send }: { send: Send }) {
  return (
    <div role="group" aria-label="Reagir" className="flex justify-between">
      {REACTIONS.map((reaction) => (
        <button
          key={reaction.id}
          type="button"
          aria-label={reaction.label}
          title={reaction.label}
          onMouseDown={keepFocus}
          onClick={(event) => {
            void send("emoji", reaction.id);
            event.currentTarget.firstElementChild?.animate(
              [
                { transform: "scale(0.86, 0.8)" },
                { transform: "translate3d(0, -34%, 0) scale(1.06, 1.12) rotate(-10deg)", offset: 0.35 },
                { transform: "scale(1.1, 0.88) rotate(4deg)", offset: 0.68 },
                { transform: "none" },
              ],
              { duration: 420, easing: "ease-out" },
            );
          }}
          className="grid size-11 place-items-center rounded-full transition-transform duration-150 ease-pop hover:-translate-y-1 active:scale-88 active:duration-50 sm:size-12"
        >
          <ReactionArt id={reaction.id} className="size-10 sm:size-11" />
        </button>
      ))}
    </div>
  );
}

const ICON = "relative col-start-1 row-start-1 transition-[transform,opacity] duration-250 ease-pop";
// The twin of the menu button, in the slot <TopBar> keeps for it.
const SEAT = {
  button:
    "right-[4.1rem] top-[calc(max(0.6rem,env(safe-area-inset-top))+0.375rem)] size-11 rounded-full bg-paper text-ink shadow-[0_0.2rem_0_var(--color-paper-deep)] duration-250 ease-pop active:translate-y-[0.15rem] active:shadow-none active:duration-75 sm:right-[4.9rem] sm:top-[1.375rem]",
  hushed: "scale-0 duration-200 ease-stage",
  icon: "size-5.5",
  panel: "w-[calc(100vw-1.5rem)] data-starting-style:-translate-y-4 data-ending-style:-translate-y-4",
} as const;

export type ComposerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Out of the way for moments that own the frame. */
  hushed: boolean;
  unread: number;
  /** Everybody but me. */
  others: PublicPlayer[];
  draft: string;
  onDraft: (text: string) => void;
  send: Send;
  setTyping: (on: boolean) => void;
  onHistory: () => void;
  /** Out of the city: only the other ghosts hear, and nothing can be thrown from there. */
  isGhostly: boolean;
  className?: string;
};

/** The button that talks, and the panel it pulls onto the stage. */
export function Composer({ open, onOpenChange, hushed, unread, others, draft, onDraft, send, setTyping, onHistory, isGhostly, className }: ComposerProps) {
  const [aiming, setAiming] = useState(false);
  const [targetId, setTargetId] = useState<PlayerId | null>(null);
  const target = others.find((player) => player.id === targetId);

  return (
    <Popover.Root
      open={open && !hushed}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) return;
        setAiming(false);
        setTargetId(null);
      }}
    >
      <Popover.Trigger
        data-social-tab=""
        inert={hushed}
        aria-label={open ? "Fechar conversa" : unread > 0 ? `Falar com a mesa, ${unread} sem ler` : "Falar com a mesa"}
        className={cn(
          "fixed z-5 grid place-items-center outline-offset-0 transition-transform",
          SEAT.button,
          hushed && SEAT.hushed,
          className,
        )}
      >
        <MessageCircle aria-hidden strokeWidth={2.6} className={cn(ICON, SEAT.icon, open && "-rotate-90 scale-50 opacity-0")} />
        <X aria-hidden strokeWidth={3} className={cn(ICON, SEAT.icon, !open && "rotate-90 scale-50 opacity-0")} />
        {unread > 0 && !open ? (
          <span key={unread} aria-hidden className="absolute -left-1 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-tomato px-1.5 text-sm font-bold tabular-nums text-ink transition-transform duration-300 ease-pop starting:scale-0">
            {Math.min(unread, 99)}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="end"
          alignOffset={-46}
          sideOffset={10}
          collisionPadding={8}
          collisionAvoidance={{ side: "shift", align: "shift" }}
          className="z-front"
        >
          <Popover.Popup
            data-social-panel=""
            // Typing is one tap away on phones: the keyboard would hide the puppets.
            initialFocus={(type) => (type === "touch" ? true : document.querySelector<HTMLElement>("[data-social-panel] input"))}
            className={cn(
              "felt felt-dark max-w-sm origin-(--transform-origin) p-3.5 outline-none sm:p-4",
              "transition-[transform,opacity] duration-320 ease-pop data-ending-style:duration-150 data-ending-style:ease-in",
              "data-starting-style:scale-85 data-starting-style:opacity-0 data-ending-style:scale-90 data-ending-style:opacity-0",
              SEAT.panel,
            )}
          >
            <Popover.Title className="sr-only">{aiming ? "Mirar em alguém" : "Falar com a mesa"}</Popover.Title>
            {aiming ? (
              <Aim
                others={others}
                target={target}
                onTarget={setTargetId}
                onBack={() => (target ? setTargetId(null) : setAiming(false))}
                send={send}
              />
            ) : (
              <div className="relative z-1 flex flex-col gap-2.5">
                {isGhostly ? <p className="text-base font-semibold leading-tight text-sand">Conversa do além: só fantasma lê.</p> : null}
                <Reactions send={send} />
                <TalkLine {...{ draft, onDraft, send, setTyping, isGhostly }} />
                <div className="-mb-1.5 flex justify-between gap-2">
                  <TextButton onClick={onHistory}>Ver a conversa</TextButton>
                  {others.length > 0 && !isGhostly ? <TextButton onClick={() => setAiming(true)}>Jogar algo</TextButton> : null}
                </div>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 rounded-paper px-1 text-base font-semibold text-sand underline decoration-sand/40 decoration-2 underline-offset-4 transition-colors duration-150 hover:text-paper hover:decoration-tungsten"
    >
      {children}
    </button>
  );
}

/** Throwing without having to hit a puppet: keyboard, voting, tiny screens. */
function Aim({ others, target, onTarget, onBack, send }: { others: PublicPlayer[]; target: PublicPlayer | undefined; onTarget: (id: PlayerId) => void; onBack: () => void; send: Send }) {
  return (
    <div className="relative z-1">
      <div className="mb-2 flex items-center gap-2.5">
        <IconButton label="Voltar" className="bg-ink" onClick={onBack}>
          <ArrowLeft className="size-5" strokeWidth={3} />
        </IconButton>
        <p className="display min-w-0 truncate text-2xl">{target ? `Em ${target.name}` : "Em quem?"}</p>
      </div>
      {target ? (
        <ThrowTray onPick={(id) => void send("throw", id, target.id)} />
      ) : (
        <ul className="no-scrollbar grid max-h-[46dvh] grid-cols-4 gap-x-1 gap-y-2 overflow-y-auto">
          {others.map((player) => (
            <li key={player.id}>
              <button
                type="button"
                onClick={() => onTarget(player.id)}
                className="flex w-full flex-col items-center rounded-paper pb-1 transition-transform duration-150 ease-pop hover:-translate-y-0.5 active:scale-92"
              >
                <span className="block w-full max-w-14">
                  <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="56px" />
                </span>
                <span className="w-full truncate text-center text-sm font-semibold">{player.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
