"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { errorText } from "@/game/GameProvider";
import { useSessionId } from "@/lib/useSessionId";
import { Button, Sheet, TextArea } from "@/ui";
import { toast } from "@/ui/toast";

const MIN = 10;
const MAX = 2000;

export function ReportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const submit = useMutation(api.feedback.submitBugReport);
  const sessionId = useSessionId();
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!sessionId || sending) return;
    if (message.trim().length < MIN) return setError("Conte um pouco mais: o que você fez e o que apareceu.");
    setSending(true);
    setError(null);
    try {
      await submit({
        sessionId,
        route: window.location.pathname,
        browserInfo: `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`,
        message,
      });
      setMessage("");
      onOpenChange(false);
      toast("Recado entregue nos bastidores. Valeu!");
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="O que deu errado?"
      description="Vai junto a página em que você está e o seu navegador, para dar para repetir o problema."
      footer={
        <Button size="lg" className="w-full" pending={sending} onClick={send}>
          {sending ? "Enviando" : "Enviar"}
        </Button>
      }
    >
      <TextArea
        label="Conte o que aconteceu"
        value={message}
        maxLength={MAX}
        counter
        rows={5}
        placeholder="Votei, a tela ficou parada na urna e o tempo acabou."
        onChange={(event) => {
          setMessage(event.target.value);
          if (error) setError(null);
        }}
        error={error}
      />
    </Sheet>
  );
}
