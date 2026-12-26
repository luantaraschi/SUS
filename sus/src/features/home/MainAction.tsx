import { cn } from "@/lib/cn";
import { Button } from "@/ui";
import css from "./home.module.css";
import type { Peek } from "./useRoomPeek";

type Face = { key: string; text: string; note?: string; go: boolean };

/** What the big slab says for each answer from the door. */
export function faceOf(code: string, peek: Peek): Face {
  if (!code) return { key: "create", text: "Criar sala", go: true };
  switch (peek.state) {
    case "typing":
      return {
        key: `typing-${peek.missing}`,
        text: peek.missing === 1 ? "Falta 1 letra" : `Faltam ${peek.missing} letras`,
        go: false,
      };
    case "looking":
      return { key: "looking", text: "Procurando a mesa", go: false };
    case "none":
      return { key: "none", text: "Não achei essa sala", note: "Confere o código com quem chamou", go: false };
    case "unknown":
      return { key: "unknown", text: "Entrar", go: true };
    case "found": {
      const { room } = peek;
      const table = room.hostName ? `Mesa de ${room.hostName}` : `Sala ${room.code}`;
      const seats = `${room.playerCount} de ${room.maxPlayers}`;
      if (!room.joinable) return { key: "full", text: "Mesa cheia", note: `${table}, ${seats}`, go: false };
      if (room.status !== "lobby") {
        return { key: "watch", text: "Entrar na plateia", note: `${table}, partida rolando`, go: true };
      }
      return { key: "join", text: "Entrar", note: `${table}, ${seats}`, go: true };
    }
  }
}

/**
 * One slab for both ways in. It never moves, only turns over, so the thumb is
 * already in the right place when the room shows up.
 */
export function MainAction({ face, pending, flips }: { face: Face; pending: boolean; flips: boolean }) {
  const body = (
    <span className="flex min-w-0 flex-col items-center gap-0.5 py-2">
      <span className="text-3xl">{face.text}</span>
      {face.note ? (
        <span className="max-w-full truncate font-body text-base font-semibold leading-tight tracking-normal">
          {face.note}
        </span>
      ) : null}
    </span>
  );
  return (
    <div key={face.key} className={cn(flips && css.flip)}>
      {face.go ? (
        <Button type="submit" size="lg" pending={pending} className="h-18 w-full px-5">
          {body}
        </Button>
      ) : (
        <div className="felt felt-dark display flex h-18 w-full items-center justify-center px-5 text-center text-sand [--lift:0.08rem]">
          {body}
        </div>
      )}
    </div>
  );
}
