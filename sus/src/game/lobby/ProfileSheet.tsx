"use client";

import { useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import type { PublicPlayer } from "../../../convex/game/types";
import { NamePlate } from "@/features/identity/NamePlate";
import { PHOTO, PuppetPicker } from "@/features/identity/PuppetPicker";
import { saveIdentity } from "@/lib/identity";
import { Button, Sheet } from "@/ui";
import { useGameMutation } from "../GameProvider";

/** New name, new puppet, without leaving the room. */
export function ProfileSheet({ me, open, onOpenChange }: { me: PublicPlayer; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Quem sobe no palco?" className="px-0 pb-0">
      <Editor me={me} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function Editor({ me, onDone }: { me: PublicPlayer; onDone: () => void }) {
  const account = useQuery(api.profiles.current);
  const photoUrl = me.avatar.imageUrl ?? account?.avatarUrl ?? null;
  const [name, setName] = useState(me.name);
  const [puppet, setPuppet] = useState(me.avatar.imageUrl ? PHOTO : me.avatar.seed);
  const [talking, setTalking] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [save, saving] = useGameMutation(api.game.lobby.updateMe);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) return setNudge((count) => count + 1);
    const usesPhoto = puppet === PHOTO && photoUrl !== null;
    const avatarSeed = usesPhoto ? me.avatar.seed : puppet;
    const saved = await save({ name: clean, avatarSeed, ...(usesPhoto ? { avatarImageUrl: photoUrl } : {}) });
    if (!saved) return setNudge((count) => count + 1);
    saveIdentity({ name: clean, avatarSeed });
    onDone();
  };

  return (
    <form onSubmit={(event) => void submit(event)}>
      <PuppetPicker
        value={puppet}
        onChange={setPuppet}
        photoUrl={photoUrl}
        talking={talking}
        className="h-72"
        plaque={<NamePlate value={name} onChange={setName} onTalk={setTalking} invalid={nudge > 0 && !name.trim()} nudge={nudge} />}
      />
      <div className="px-6 pt-6">
        <Button type="submit" tone="mint" pending={saving} className="w-full">
          Ficou bom
        </Button>
      </div>
    </form>
  );
}
