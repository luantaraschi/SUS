"use client";

import { DoorOpen, Menu, QrCode } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { LOBBY_CUE } from "@/director/cues";
import { useDirector } from "@/director/useDirector";
import { CURTAIN_MS, stage } from "@/stage";
import { Button, Confirm, IconButton, Sheet } from "@/ui";
import { cn } from "@/lib/cn";
import { useGame, useGameMutation } from "../GameProvider";
import { HubLink } from "../HubLink";
import { SocialLayer } from "../social/SocialLayer";
import { Counter } from "./Counter";
import { packSize, summarize } from "./format";
import { ModeRack } from "./ModeRack";
import { RoomCode } from "./RoomCode";
import { SettingsDesk } from "./SettingsDesk";
import { Ticket } from "./Ticket";
import { Troupe } from "./Troupe";
import { useDesk } from "./useDesk";
import { useInvite } from "./useInvite";
import css from "./lobby.module.css";

const GameMenu = dynamic(() => import("../GameMenu").then((mod) => mod.GameMenu), { ssr: false });
const InviteSheet = dynamic(() => import("./InviteSheet").then((mod) => mod.InviteSheet), { ssr: false });
const PackSheet = dynamic(() => import("./PackSheet").then((mod) => mod.PackSheet), { ssr: false });
const ProfileSheet = dynamic(() => import("./ProfileSheet").then((mod) => mod.ProfileSheet), { ssr: false });

type Panel = "invite" | "desk" | "pack" | "profile" | "leave" | "menu";

/** Before the show: the troupe gathers while the host sets the match up. */
export function Lobby() {
  const { me, players, isHost, code, player: playerOf } = useGame();
  const router = useRouter();
  const invite = useInvite(code);
  const desk = useDesk();
  const { open, seen, show, hide } = usePanels();

  const [start, starting] = useGameMutation(api.game.match.start);
  const [leave] = useGameMutation(api.game.lobby.leave);
  const [addBot] = useGameMutation(api.game.lobby.addBot);
  const [removeBot] = useGameMutation(api.game.lobby.removeBot);
  useDirector(LOBBY_CUE, "lobby", null);

  const people = players.filter((player) => !player.isSpectator);
  const masterName = playerOf(desk.settings.masterId)?.name ?? null;

  // The curtain hides the door closing; the room opens it again on its way out.
  const walkOut = async () => {
    playSfx("curtainClose");
    stage.curtain("closed");
    // Leaving first would show the front door through the gap.
    await new Promise((done) => setTimeout(done, CURTAIN_MS.close));
    if (await leave({})) router.push("/");
    else stage.curtain("open");
  };

  return (
    <main className={css.lobby}>
      <h1 className="sr-only">Sala {invite.hidden ? "" : code}, antes do show</h1>

      <header className={css.bar}>
        <IconButton label="Sair da sala" onClick={() => show("leave")}>
          <DoorOpen className="size-5" strokeWidth={2.75} />
        </IconButton>
        <HubLink isTight />
        <IconButton label="Mostrar o QR da sala" className="ml-auto" onClick={() => show("invite")}>
          <QrCode className="size-5" strokeWidth={2.75} />
        </IconButton>
        {/* The talk button of <SocialLayer> goes here, as in the match. */}
        <span aria-hidden className="size-11 shrink-0" />
        <IconButton label="Menu da sala" onClick={() => show("menu")}>
          <Menu className="size-5" strokeWidth={3} />
        </IconButton>
      </header>

      <RoomCode code={code} invite={invite} className={css.code} />
      <ModeRack mode={desk.mode} canEdit={isHost} onChange={desk.changeMode} className={css.modes} />
      <Ticket
        hasPack={desk.mode.content !== null}
        packTitle={desk.mode.playbill?.title ?? desk.pack?.title ?? null}
        packSize={desk.mode.playbill?.note ?? (desk.pack ? packSize(desk.pack.count, desk.mode) : null)}
        lines={summarize(desk.mode, desk.settings, masterName, people.length)}
        canEdit={isHost}
        onOpenPack={() => {
          playSfx("tap");
          show("pack");
        }}
        onOpenDesk={() => {
          playSfx("tap");
          show("desk");
        }}
        className={css.ticket}
      />
      <Troupe
        players={people}
        meId={me.id}
        isHost={isHost}
        canAddBot={isHost && people.length < desk.settings.maxPlayers}
        onEditMe={() => show("profile")}
        onAddBot={() => void addBot({})}
        onRemoveBot={(player) => void removeBot({ targetId: player.id })}
        className={css.people}
      />
      <aside aria-label="Ajustes da partida" className={isHost ? cn("board", css.desk) : cn("paper", css.programme)}>
        {isHost ? null : <h2 className="display pb-2 text-3xl">O programa</h2>}
        <SettingsDesk compact desk={desk} people={people} onOpenPack={() => show("pack")} />
      </aside>
      <div className={css.counter}>
        <Counter
          starting={starting}
          onStart={() => void desk.settled().then(() => start({}))}
          onShare={() => void invite.share()}
        />
      </div>

      <Sheet
        open={open === "desk"}
        onOpenChange={hide}
        title={isHost ? "Do seu jeito" : "O programa"}
        description={isHost ? undefined : "Quem muda é o host."}
        footer={
          isHost ? (
            <Button tone="tungsten" className="w-full" onClick={hide}>
              Fechou
            </Button>
          ) : undefined
        }
      >
        <SettingsDesk desk={desk} people={people} onOpenPack={() => show("pack")} />
      </Sheet>
      {seen.has("invite") ? <InviteSheet code={code} invite={invite} open={open === "invite"} onOpenChange={hide} /> : null}
      {seen.has("pack") ? <PackSheet desk={desk} open={open === "pack"} onOpenChange={hide} /> : null}
      {seen.has("profile") ? <ProfileSheet me={me} open={open === "profile"} onOpenChange={hide} /> : null}
      <Confirm
        open={open === "leave"}
        onOpenChange={hide}
        title="Já vai?"
        description={isHost && people.some((player) => !player.isBot && player.id !== me.id) ? "Quem ficar assume a sala no seu lugar." : "Dá para voltar com o mesmo código."}
        confirmLabel="Sair"
        cancelLabel="Fico"
        onConfirm={() => void walkOut()}
      />
      {seen.has("menu") ? <GameMenu open={open === "menu"} onOpenChange={(next) => (next ? show("menu") : hide())} /> : null}
      <SocialLayer />
    </main>
  );
}

/** One sheet at a time. Heavy ones load on first use and then stay mounted, so they can animate out. */
function usePanels() {
  const [open, setOpen] = useState<Panel | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<Panel>>(new Set());
  return {
    open,
    seen,
    show: (panel: Panel) => {
      setSeen((current) => new Set(current).add(panel));
      setOpen(panel);
    },
    hide: () => setOpen(null),
  };
}
