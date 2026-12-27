"use client";

import { useCallback } from "react";
import { api } from "../../../convex/_generated/api";
import type { ModeId, PackRef, RoomSettings, RoomView } from "../../../convex/game/types";
import { useGame, useGameMutation, useGameState } from "../GameProvider";
import { modeInfo } from "../modes";
import { useOptimisticPatch } from "./useOptimisticPatch";

type Choice = { modeId: ModeId; pack: RoomView["pack"] };

/** Everything about the coming match, with the host's edits already applied. */
export function useDesk() {
  const { room, isHost } = useGame();
  // Only the preview in /dev/cena has no session; edits just stay local there.
  const online = useGameState().sessionId !== null;
  const [saveSettings] = useGameMutation(api.game.lobby.updateSettings);
  const [saveMode] = useGameMutation(api.game.lobby.setMode);
  const [savePack] = useGameMutation(api.game.lobby.setPack);

  const sendSettings = useCallback((patch: Partial<RoomSettings>) => saveSettings({ patch }), [saveSettings]);
  const sendChoice = useCallback(
    async ({ modeId, pack }: Partial<Choice>) => {
      if (modeId && !(await saveMode({ modeId }))) return false;
      return pack ? savePack({ ref: pack.ref }) : true;
    },
    [saveMode, savePack],
  );

  const settings = useOptimisticPatch<RoomSettings>(room.settings, online ? sendSettings : null);
  const choice = useOptimisticPatch<Choice>({ modeId: room.modeId, pack: room.pack }, online ? sendChoice : null);

  const mode = modeInfo(choice.value.modeId);
  // The server swaps the pack along with the kind of content. Until it says
  // which one came in, show none rather than the one that is on its way out.
  const packIsStale = online && modeInfo(room.modeId).content !== mode.content && choice.value.pack === room.pack;

  const { change: changeSettings, settled: settingsSettled } = settings;
  const { change: changeChoice, settled: choiceSettled } = choice;
  const settled = useCallback(
    () => Promise.all([settingsSettled(), choiceSettled()]).then(() => undefined),
    [settingsSettled, choiceSettled],
  );

  return {
    canEdit: isHost,
    mode,
    pack: packIsStale || mode.content === null ? null : choice.value.pack,
    settings: { ...settings.value, impostors: Math.min(settings.value.impostors, room.impostorCap) },
    impostorCap: room.impostorCap,
    changeSettings,
    changeMode: useCallback((modeId: ModeId) => changeChoice({ modeId }), [changeChoice]),
    changePack: useCallback(
      (pack: { ref: PackRef; title: string; count: number }) => changeChoice({ pack }),
      [changeChoice],
    ),
    settled,
  };
}

export type Desk = ReturnType<typeof useDesk>;
