"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { LIMITS } from "../../../convex/game/types";
import { saveIdentity, useIdentity } from "@/lib/identity";
import { useSessionId } from "@/lib/useSessionId";
import { resolveCast } from "@/stage/cast";
import { toast } from "@/ui/toast";

export type Account = {
  /** "loading" still carries the name and puppet saved in this browser. */
  status: "loading" | "guest" | "member";
  name: string;
  avatarSeed: string;
  /** Account photo in use, if any. */
  photo: Photo | null;
  /** Photo that came from Google, available even when a puppet is in use. */
  googlePhoto: Photo | null;
  email: string | null;
  /** Saves in this browser and, with a session, in the account too. */
  save: (next: { name: string; avatarSeed: string; photo: Photo | null }) => Promise<void>;
};

/** `storageId` is null for the photo that lives at Google. */
export type Photo = { url: string; storageId: Id<"_storage"> | null };

// Once per page load and per account, however many components use the hook.
let linkedUser: string | null = null;
let carryIdentity = false;

/** A brand new account keeps the name and puppet this browser already used. */
export function carryIdentityToNewAccount(carry: boolean) {
  carryIdentity = carry;
}

export function useAccount(): Account {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const sessionId = useSessionId();
  const identity = useIdentity();
  const profile = useQuery(api.profiles.current, isAuthenticated ? {} : "skip");
  const linkSession = useMutation(api.users.linkSession);
  const updateProfile = useMutation(api.profiles.updateMyProfile);

  useEffect(() => {
    if (!profile || !sessionId || linkedUser === profile.userId) return;
    linkedUser = profile.userId;
    linkSession({ sessionId })
      .then((linked) => {
        if (!linked?.matches) return;
        toast(linked.matches === 1 ? "Uma partida sua foi para a conta." : `${linked.matches} partidas suas foram para a conta.`);
      })
      .catch(() => {
        linkedUser = null;
      });
    if (carryIdentity) {
      carryIdentity = false;
      const displayName = (identity.name.trim() || profile.displayName).slice(0, LIMITS.nameLength);
      updateProfile({ displayName, avatarMode: "generated", avatarSeed: identity.avatarSeed }).catch(() => undefined);
    } else {
      saveIdentity({ name: profile.displayName, avatarSeed: resolveCast(profile.avatarSeed).id });
    }
  }, [profile, sessionId, linkSession, updateProfile, identity]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) linkedUser = null;
  }, [isLoading, isAuthenticated]);

  const name = profile?.displayName ?? identity.name;
  const avatarSeed = resolveCast(profile?.avatarSeed ?? identity.avatarSeed).id;
  const isMember = Boolean(profile);

  const save = useCallback<Account["save"]>(
    async ({ name, avatarSeed, photo }) => {
      saveIdentity({ name, avatarSeed });
      if (!isMember) return;
      await updateProfile({
        displayName: name,
        avatarMode: photo ? "upload" : "generated",
        avatarSeed,
        ...(photo?.storageId ? { avatarStorageId: photo.storageId } : {}),
      });
    },
    [isMember, updateProfile],
  );

  return useMemo(
    () => ({
      status: profile ? "member" : isLoading || (isAuthenticated && profile === undefined) ? "loading" : "guest",
      name,
      avatarSeed,
      photo: profile?.avatarUrl ? { url: profile.avatarUrl, storageId: profile.avatarStorageId } : null,
      googlePhoto: profile?.authImageUrl ? { url: profile.authImageUrl, storageId: null } : null,
      email: profile?.email ?? null,
      save,
    }),
    [profile, isLoading, isAuthenticated, name, avatarSeed, save],
  );
}
