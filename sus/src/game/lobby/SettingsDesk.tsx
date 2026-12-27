"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { LIMITS, TIME_OPTIONS, type PlayerId, type PublicPlayer } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { Stepper, Toggle } from "@/ui";
import { formatTime, packSize, sayKnockout } from "./format";
import { capitalize, type ModeInfo } from "../modes";
import css from "./lobby.module.css";
import type { SettingKey } from "../modes";
import type { Desk } from "./useDesk";


type Props = {
  desk: Desk;
  people: PublicPlayer[];
  onOpenPack: () => void;
  /** Beside the stage, where every line counts. */
  compact?: boolean;
};

const roundsLabel = ({ roundName }: ModeInfo) => (roundName ? capitalize(roundName.many) : "Rodadas");

/** The host turns the knobs, everybody else reads the programme. */
export function SettingsDesk(props: Props) {
  return props.desk.canEdit ? <Knobs {...props} /> : <Programme {...props} />;
}

/** Steps through a fixed list, so the control keeps one size for any value. */
function TimeStepper({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly number[];
  value: number;
  onChange: (seconds: number) => void;
}) {
  const found = options.indexOf(value);
  return (
    <Stepper
      label={label}
      value={found < 0 ? 0 : found}
      min={0}
      max={options.length - 1}
      format={(index) => formatTime(options[index])}
      onChange={(index) => onChange(options[index])}
    />
  );
}

function Knobs({ desk, people, onOpenPack, compact = false }: Props) {
  const { settings, impostorCap, changeSettings } = desk;
  const seated = people.length;

  const knobs: Record<SettingKey, ReactNode> = {
    masterId: <MasterPicker people={people} value={settings.masterId} onChange={(masterId) => changeSettings({ masterId })} />,
    rounds: (
      <Stepper label={roundsLabel(desk.mode)} value={settings.rounds} min={LIMITS.minRounds} max={LIMITS.maxRounds} onChange={(rounds) => changeSettings({ rounds })} />
    ),
    impostors: (
      <Stepper
        label="Impostores"
        hint={impostorCap === 1 && !compact ? `1 até ${desk.mode.settings.includes("masterId") ? 7 : 6} pessoas` : undefined}
        value={settings.impostors}
        min={1}
        max={impostorCap}
        onChange={(impostors) => changeSettings({ impostors })}
      />
    ),
    hintLevel: (
      <Toggle
        label="Dica para o SUS"
        checked={settings.hintLevel === "hint"}
        onChange={(on) => changeSettings({ hintLevel: on ? "hint" : "none" })}
      />
    ),
    lastChance: (
      <Toggle
        label="Última chance"
        hint={compact ? undefined : `Se cair, o SUS ainda tenta ${desk.mode.secret.the}`}
        checked={settings.lastChance}
        onChange={(lastChance) => changeSettings({ lastChance })}
      />
    ),
    laps: <Stepper label="Voltas" value={settings.laps} min={1} max={LIMITS.maxLaps} onChange={(laps) => changeSettings({ laps })} />,
    drawLaps: (
      <Stepper
        label={"Voltas até\u00a0o\u00a0voto"}
        value={settings.drawLaps}
        min={1}
        max={LIMITS.maxDrawLaps}
        onChange={(drawLaps) => changeSettings({ drawLaps })}
      />
    ),
    lives: (
      <Stepper
        label="Vidas"
        // Even where every line counts: nobody guesses that a full table takes an hour.
        hint={`Dá ${sayKnockout(seated, settings)}`}
        value={settings.lives}
        min={1}
        max={LIMITS.maxLives}
        onChange={(lives) => changeSettings({ lives })}
      />
    ),
    questions: (
      <Stepper label="Perguntas" hint={compact ? undefined : "Por rodada"} value={settings.questions} min={1} max={LIMITS.maxQuestions} onChange={(questions) => changeSettings({ questions })} />
    ),
    gestures: (
      <Stepper label="Gestos" value={settings.gestures} min={1} max={LIMITS.maxGestures} onChange={(gestures) => changeSettings({ gestures })} />
    ),
    turnTime: <TimeStepper label={desk.mode.turnLabel ?? ""} options={TIME_OPTIONS.turnTime} value={settings.turnTime} onChange={(turnTime) => changeSettings({ turnTime })} />,
    discussionTime: (
      <TimeStepper label="Debate" options={TIME_OPTIONS.discussionTime} value={settings.discussionTime} onChange={(discussionTime) => changeSettings({ discussionTime })} />
    ),
    votingTime: <TimeStepper label="Votação" options={TIME_OPTIONS.votingTime} value={settings.votingTime} onChange={(votingTime) => changeSettings({ votingTime })} />,
    maxPlayers: (
      <Stepper
        label="Lugares"
        value={settings.maxPlayers}
        min={Math.min(LIMITS.maxPlayers, Math.max(LIMITS.minPlayers, seated))}
        max={LIMITS.maxPlayers}
        onChange={(maxPlayers) => changeSettings({ maxPlayers })}
      />
    ),
  };

  return (
    <div className="flex flex-col">
      {desk.mode.content === null ? null : <button
        type="button"
        onClick={() => {
          playSfx("tap");
          onOpenPack();
        }}
        className="paper mb-2 flex min-h-15 w-full items-center justify-between gap-3 px-4 py-2 text-left transition-transform duration-150 ease-out active:scale-98"
      >
        <span className="min-w-0">
          <span key={desk.pack?.title} className={cn("display block truncate text-2xl", css.caption)}>
            {desk.pack?.title ?? " "}
          </span>
          <span className="block text-base leading-tight text-ink/75">
            {desk.pack ? packSize(desk.pack.count, desk.mode) : " "}
          </span>
        </span>
        <span className="flex shrink-0 items-center text-base font-semibold">
          Trocar
          <ChevronRight aria-hidden className="size-5" strokeWidth={3} />
        </span>
      </button>}
      {desk.mode.settings.map((key) => (
        <div key={key} className={compact ? undefined : "py-1"}>
          {knobs[key]}
        </div>
      ))}
    </div>
  );
}

function MasterPicker({
  people,
  value,
  onChange,
}: {
  people: PublicPlayer[];
  value: PlayerId | null;
  onChange: (id: PlayerId | null) => void;
}) {
  const humans = people.filter((player) => !player.isBot);
  const chosen = humans.find((player) => player.id === value);
  const pick = (id: PlayerId | null) => {
    playSfx("toggle");
    onChange(id);
  };
  return (
    <fieldset className="pb-1">
      <legend className="flex w-full items-baseline justify-between gap-3">
        <span className="text-lg font-semibold">Mestre</span>
        <span className="truncate text-base text-sand">{chosen ? chosen.name : "um por rodada"}</span>
      </legend>
      <div className="-mx-1 mt-1.5 flex flex-wrap gap-1.5 px-1">
        <button
          type="button"
          aria-pressed={!chosen}
          onClick={() => pick(null)}
          className={cn(
            "min-h-14 rounded-[0.9rem] px-3.5 text-base font-semibold transition-colors duration-200 active:scale-95",
            chosen ? "bg-ink/80 text-sand" : "bg-tungsten text-ink",
          )}
        >
          Rodízio
        </button>
        {humans.map((player) => (
          <button
            key={player.id}
            type="button"
            aria-pressed={player.id === chosen?.id}
            aria-label={`${player.name} é mestre a partida toda`}
            title={player.name}
            onClick={() => pick(player.id)}
            className={cn(
              "size-14 overflow-hidden rounded-[0.9rem] px-0.5 pt-1.5 transition-[background-color,transform] duration-200 active:scale-92",
              player.id === chosen?.id ? "bg-tungsten" : "bg-ink/80",
            )}
          >
            <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="56px" />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Read only. A value that changes drops in, so the table notices. */
function Programme({ desk, people }: Props) {
  const { settings } = desk;
  const text: Record<SettingKey, [string, string]> = {
    masterId: ["Mestre", people.find((player) => player.id === settings.masterId)?.name ?? "Um por rodada"],
    rounds: [roundsLabel(desk.mode), String(settings.rounds)],
    impostors: ["Impostores", String(settings.impostors)],
    hintLevel: ["Dica para o SUS", settings.hintLevel === "hint" ? "Tem" : "Não tem"],
    lastChance: ["Última chance", settings.lastChance ? "Vale" : "Não vale"],
    laps: ["Voltas", String(settings.laps)],
    drawLaps: ["Voltas até o voto", String(settings.drawLaps)],
    lives: ["Vidas", String(settings.lives)],
    questions: ["Perguntas", `${settings.questions} por rodada`],
    gestures: ["Gestos", String(settings.gestures)],
    turnTime: [desk.mode.turnLabel ?? "", formatTime(settings.turnTime)],
    discussionTime: ["Debate", formatTime(settings.discussionTime)],
    votingTime: ["Votação", formatTime(settings.votingTime)],
    maxPlayers: ["Lugares", `${people.length} de ${settings.maxPlayers}`],
  };
  const pack: [string, string][] = desk.mode.content === null ? [] : [["Pacote", desk.pack?.title ?? " "]];
  const rows: [string, string][] = [...pack, ...desk.mode.settings.map((key) => text[key])];
  if (desk.mode.isKnockout) rows.push(["Duração", sayKnockout(people.length, settings)]);
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-1.5">
          <dt className="shrink-0 text-lg">{label}</dt>
          <span aria-hidden className="mb-1 min-w-4 flex-1 border-b-2 border-dotted border-current opacity-30" />
          <dd key={value} className={cn("display max-w-[60%] truncate text-2xl", css.caption)}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
