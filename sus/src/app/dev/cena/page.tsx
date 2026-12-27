import { notFound } from "next/navigation";
import { isOrderKind } from "../../../../convex/game/orders";
import { PHASE_IDS, type ModeId, type PhaseId } from "../../../../convex/game/types";
import { Scene } from "@/game/dev/Scene";
import type { SceneOptions } from "@/game/dev/fixtures";

/**
 * Any screen, any table, no match needed. Development only.
 * /dev/cena?phase=verdict&mode=word&n=8&role=impostor&outcome=escaped&host=1&done=1&call=1&sus=2&stress=1&missed=1&hint=0&loud=1&num=7&duel=1&final=1&ghost=1&q=3&kind=face&bots=3&skip=5000
 */
export default async function ScenePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const query = await searchParams;
  const phases: readonly string[] = [...PHASE_IDS, "lobby", "podium"];
  return (
    <Scene
      phase={(phases.includes(query.phase ?? "") ? query.phase : "lobby") as PhaseId | "lobby" | "podium"}
      mode={(query.mode ?? "word") as ModeId}
      count={Math.min(12, Math.max(1, Number(query.n ?? 6)))}
      role={(query.role ?? "crew") as SceneOptions["role"]}
      host={query.host !== "0"}
      outcome={(query.outcome ?? "caught") as SceneOptions["outcome"]}
      done={query.done === "1"}
      calling={query.call === "1"}
      missed={query.missed === "1"}
      hint={query.hint !== "0"}
      outLoud={query.loud === "1"}
      duel={Math.min(3, Math.max(0, Number(query.duel ?? 0)))}
      final={query.final === "1"}
      number={Math.min(10, Math.max(0, Number(query.num ?? 7)))}
      questions={Math.min(6, Math.max(1, Number(query.q ?? 3)))}
      kind={isOrderKind(query.kind ?? "") ? (query.kind as SceneOptions["kind"]) : "point"}
      bots={Math.min(11, Math.max(0, Number(query.bots ?? 1)))}
      skip={Number(query.skip ?? 0)}
      impostors={Math.min(3, Math.max(1, Number(query.sus ?? 1)))}
      ghost={query.ghost === "1"}
      stress={query.stress === "1"}
    />
  );
}
