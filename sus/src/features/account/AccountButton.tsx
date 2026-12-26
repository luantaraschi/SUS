"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { useSessionId } from "@/lib/useSessionId";
import { Puppet } from "@/stage";
import { Button } from "@/ui";
import { useAccount } from "./useAccount";

const SignInSheet = dynamic(() => import("./SignInSheet").then((mod) => mod.SignInSheet), { ssr: false });

/** Corner of the home screen: a way in or, with a session, your own face. */
export function AccountButton({ className }: { className?: string }) {
  const account = useAccount();
  const hydrated = useSessionId() !== null;
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const known = hydrated && account.status !== "loading";

  return (
    <div className={cn("flex min-h-12 items-center justify-end transition-opacity duration-300", !known && "opacity-0", className)}>
      {account.status === "member" ? (
        <Link
          href="/profile"
          onClick={() => playSfx("tap")}
          aria-label={`Seu perfil, ${account.name}`}
          className="group flex max-w-56 items-center gap-2.5 rounded-full"
        >
          <span className="display display-shadow hidden truncate text-2xl sm:block">{account.name}</span>
          <span className="relative block size-12 shrink-0 overflow-hidden rounded-full bg-velvet shadow-[0_0_0_3px_var(--color-paper),0_0.35rem_0.8rem_rgb(10_4_6/0.5)] transition-transform duration-200 ease-pop group-hover:-rotate-4 group-hover:scale-105 group-active:scale-95">
            {account.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- remote user photo
              <img src={account.photo.url} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
            ) : (
              <Puppet seed={account.avatarSeed} idle={false} sizes="48px" className="translate-y-[6%]" />
            )}
          </span>
        </Link>
      ) : (
        <Button
          tone="dark"
          size="sm"
          disabled={!known}
          onClick={() => {
            setTouched(true);
            setOpen(true);
          }}
        >
          Conta
        </Button>
      )}
      {touched ? <SignInSheet open={open} onOpenChange={setOpen} /> : null}
    </div>
  );
}
