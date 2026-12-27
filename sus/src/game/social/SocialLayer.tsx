"use client";

import { useEffect, useMemo, useState } from "react";
import type { PhaseId, PlayerId } from "../../../convex/game/types";
import { serverNow } from "@/director/clock";
import { useGame } from "../GameProvider";
import { narrate } from "./catalog";
import { Composer } from "./Composer";
import { FeltDefs } from "./FeltIcon";
import { History } from "./History";
import { Overlay } from "./Overlay";
import { ThrowMenu } from "./ThrowTray";
import { isGhostNow, useSocial } from "./useSocial";

/** Phases where tapping a puppet already means something else. */
const TAP_IS_VOTE: readonly PhaseId[] = ["voting", "runoff", "night"];
/** Phases that own the whole frame. Puppets can still be hit. */
const HUSHED: readonly PhaseId[] = ["intro", "count", "verdict"];
const CONTROLS = "button, a, label, input, textarea, select, [role=button], [role=radio], [role=option], [data-no-throw]";

/**
 * Talking and mischief, on top of any screen with puppets: match, lobby and
 * podium. The button sits in the top bar next to the menu; `className` moves it
 * when a screen needs that spot.
 */
export function SocialLayer({ className }: { className?: string }) {
  const game = useGame();
  const { me, my, players, round, room, nameOf } = game;
  const phase = room.status === "playing" ? (round?.phase ?? null) : null;
  const seq = round?.phaseSeq ?? 0;
  const { events, typingIds, send, setTyping } = useSocial();

  const [panel, setPanel] = useState<"none" | "talk" | "history">("none");
  const [draft, setDraft] = useState("");
  const [readAt, setReadAt] = useState(serverNow);
  // The phase is part of the aim, so a scene change puts the tomato away.
  const [aim, setAim] = useState<{ id: PlayerId; seq: number; open: boolean } | null>(null);
  const target = players.find((player) => player.id === aim?.id) ?? null;
  const aimOpen = Boolean(aim?.open && target && aim.seq === seq);

  const others = useMemo(() => players.filter((player) => player.id !== me.id), [players, me.id]);
  const unread = events.filter((event) => event.kind === "text" && event.playerId !== me.id && event.sentAt > readAt).length;
  const isGhostly = isGhostNow(my, round);
  // At night the living keep quiet, all of them, whatever they are.
  // Whoever walked out of a city and came back may know too much: silence until the results.
  const isMuted = Boolean(my?.hasLeft && round?.city && phase !== "results");
  const hushed = isMuted || (phase !== null && (HUSHED.includes(phase) || (phase === "night" && !isGhostly)));
  const canTap = !isMuted && !isGhostly && (phase === null || !TAP_IS_VOTE.includes(phase));

  function show(next: typeof panel) {
    setPanel(next);
    setReadAt(serverNow());
  }

  useEffect(() => {
    if (!canTap) return;
    const spotOf = (event: Event) => {
      const hit = event.target;
      if (!(hit instanceof Element) || event.defaultPrevented || hit.closest(CONTROLS)) return null;
      return hit.closest<HTMLElement>("[data-player-id]");
    };
    const press = (event: Event) => {
      // Felt gives under the finger, before anything opens.
      const puppet = spotOf(event)?.querySelector(".puppet");
      puppet?.animate([{ transform: "none" }, { transform: "scale(1.06, 0.9)", offset: 0.35 }, { transform: "scale(0.98, 1.04)", offset: 0.7 }, { transform: "none" }], {
        duration: 300,
        easing: "ease-out",
      });
    };
    const tap = (event: Event) => {
      const id = spotOf(event)?.dataset.playerId as PlayerId | undefined;
      if (!id) return;
      if (id === me.id) {
        setPanel("talk");
        setReadAt(serverNow());
        return;
      }
      setAim((now) => ({ id, seq, open: !(now?.open && now.id === id && now.seq === seq) }));
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("click", tap);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("click", tap);
    };
  }, [canTap, me.id, seq]);

  // The first tomato must not arrive before its own picture.
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const src of ["/art/props/tomate.webp", "/art/props/tomate-splat.webp"]) new Image().src = src;
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const latest = events.at(-1);
  const said =
    latest && latest.sentAt > readAt && latest.playerId !== me.id && (latest.kind === "text" || latest.targetId === me.id)
      ? narrate(latest, nameOf)
      : null;
  const line = { draft, onDraft: setDraft, send, setTyping, isGhostly };

  return (
    <>
      <FeltDefs />
      {canTap ? <style>{"[data-player-id]{cursor:pointer}"}</style> : null}
      <Overlay typingIds={typingIds} meId={me.id} nameOf={nameOf} />
      <Composer
        {...line}
        open={panel === "talk"}
        onOpenChange={(open) => show(open ? "talk" : "none")}
        hushed={hushed}
        unread={unread}
        others={others}
        onHistory={() => show("history")}
        className={className}
      />
      <ThrowMenu
        target={target}
        open={aimOpen && canTap}
        onClose={() => setAim((now) => now && { ...now, open: false })}
        onPick={(id) => {
          if (target) void send("throw", id, target.id);
          setAim((now) => now && { ...now, open: false });
        }}
      />
      <History {...line} open={panel === "history"} onOpenChange={(open) => show(open ? "history" : "none")} events={events} game={game} />
      <p aria-live="polite" className="sr-only">
        {panel === "history" ? null : said}
      </p>
    </>
  );
}
