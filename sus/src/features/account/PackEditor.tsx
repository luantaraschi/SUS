"use client";

import { useMutation } from "convex/react";
import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { isOrderKind, orderText, susOrder } from "../../../convex/game/orders";
import { polesOf } from "../../../convex/game/scale";
import { errorText } from "@/game/GameProvider";
import { cn } from "@/lib/cn";
import { stage } from "@/stage";
import { Button, Segmented, TextArea, TextField } from "@/ui";
import { toast } from "@/ui/toast";
import { savePackDraft, type PackDraft } from "./packDraft";
import { PACK_LIMITS, parsePack, type PackKind, type PackLine } from "./parsePack";
import { useAccount } from "./useAccount";

const SignInSheet = dynamic(() => import("./SignInSheet").then((mod) => mod.SignInSheet), { ssr: false });

const ENOUGH = 10;

type Copy = {
  one: string;
  many: string;
  /** "Escreva pelo menos..." */
  atLeast: string;
  modes: string;
  hint: string;
  placeholder: string;
  /** Before there is anything to preview. */
  empty: string;
  /** The name of the second half of a line, in the preview. Null when it has none, or when it is the two ends of a ruler. */
  second: string | null;
};

const COPY: Record<PackKind, Copy> = {
  word: {
    one: "palavra",
    many: "palavras",
    atLeast: "uma palavra",
    modes: "Serve no modo Palavra e no modo Desenho.",
    hint: "Uma por linha. A dica do impostor vem depois de dois pontos e é opcional.",
    placeholder: "Feijoada: pede uma soneca depois\nTia do zap: figurinha às seis da manhã\nFusca",
    empty: "Escreva ou cole a lista. Cada linha vira um papel de envelope.",
    second: "Impostor",
  },
  question: {
    one: "par",
    many: "pares",
    atLeast: "um par",
    modes: "Serve no modo Pergunta.",
    hint: "Um par por linha: a pergunta da mesa e, logo depois, a do impostor.",
    placeholder:
      "Que comida lembra a casa da sua avó? Que comida você faria para impressionar?\nQuantos cafés você toma por dia? Quantos alarmes você põe para acordar?",
    empty: "Escreva ou cole a lista. Cada linha vira duas perguntas: uma para a mesa, outra para o impostor.",
    second: "Impostor",
  },
  pair: {
    one: "par",
    many: "pares",
    atLeast: "um par",
    modes: "Serve nos modos Irmãs e Sósia.",
    hint: "Um par de palavras por linha, com uma barra no meio. O sorteio decide qual das duas vai para a mesa.",
    placeholder: "Praia / Piscina\nSogra / Cunhada\nBoteco / Padaria",
    empty: "Escreva ou cole a lista. Cada linha vira duas irmãs: uma vai para a mesa, a outra para o impostor.",
    second: "Irmã",
  },
  scale: {
    one: "escala",
    many: "escalas",
    atLeast: "uma escala",
    modes: "Serve no modo De 0 a 10.",
    hint: "Uma por linha: o tema, dois pontos, o que é um 0 e o que é um 10, com uma barra no meio.",
    placeholder: "Comida: horrível / perfeita\nDesculpa para faltar: ninguém acredita / comovente\nTio no churrasco: some / assume a grelha",
    empty: "Escreva ou cole a lista. Cada linha vira uma régua, e o número secreto sai no sorteio.",
    second: null,
  },
  theme: {
    one: "tema",
    many: "temas",
    atLeast: "um tema",
    modes: "Serve no modo Lanterna.",
    hint: "Um por linha. A letra sai no sorteio, então prefira temas com muita resposta possível.",
    placeholder: "Melhor desculpa para faltar\nMelhor lanche da madrugada\nMelhor apelido de cachorro",
    empty: "Escreva ou cole a lista. Cada linha vira um tema, e a letra sai na hora.",
    second: null,
  },
  order: {
    one: "ordem",
    many: "ordens",
    atLeast: "uma ordem",
    modes: "Serve no modo Três, dois, um!",
    hint: "Uma por linha. Comece com Aponte, Careta ou Dedos, dois pontos e o resto da ordem.",
    placeholder: "Aponte: quem chega sempre atrasado\nCareta: quem viu a conta do bar\nDedos: quantos cafés você já tomou hoje",
    empty: "Escreva ou cole a lista. Cada linha vira uma ordem, e o impostor só fica sabendo o tipo do gesto.",
    second: "Impostor",
  },
};

export function PackEditor({ initial, onDone }: { initial: PackDraft; onDone: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<PackKind>(initial.kind);
  const [text, setText] = useState(initial.text);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ field: "title" | "text" | "save"; text: string } | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [touched, setTouched] = useState(false);
  const account = useAccount();
  const savePack = useMutation(api.packs.savePack);
  const desk = useRef<HTMLDivElement>(null);

  const saveOnceIn = useRef(false);

  const copy = COPY[kind];
  // The list can be long; typing never waits for the preview.
  const deferredText = useDeferredValue(text);
  const lines = useMemo(() => parsePack(deferredText, kind), [deferredText, kind]);
  const good = useMemo(() => lines.filter((line) => !line.problem), [lines]);
  const broken = lines.length - good.length;

  const draft = useRef<PackDraft>(initial);
  useEffect(() => {
    draft.current = { packId: initial.packId, title, kind, text };
    // Opening a pack just to look leaves no draft behind.
    if (title === initial.title && kind === initial.kind && text === initial.text) return;
    const timer = setTimeout(() => savePackDraft(draft.current), 400);
    return () => clearTimeout(timer);
  }, [initial, title, kind, text]);

  const fieldOf = (selector: "input" | "textarea") =>
    desk.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector === "input" ? 'input[name="titulo"]' : "textarea");

  /** Puts the cursor on the line that needs fixing, already selected. */
  const goToLine = (line: number) => {
    const area = fieldOf("textarea") as HTMLTextAreaElement | null | undefined;
    if (!area) return;
    const rows = text.split("\n");
    const start = rows.slice(0, line - 1).reduce((sum, row) => sum + row.length + 1, 0);
    area.focus();
    area.setSelectionRange(start, start + (rows[line - 1]?.length ?? 0));
    area.scrollTop = (area.scrollHeight / rows.length) * Math.max(0, line - 3);
    area.scrollIntoView({ block: "center" });
  };

  const save = async () => {
    const current = parsePack(text, kind).filter((line) => !line.problem);
    if (!title.trim()) {
      setProblem({ field: "title", text: "Dê um nome ao pacote." });
      playSfx("error");
      return fieldOf("input")?.focus();
    }
    if (current.length === 0) {
      setProblem({ field: "text", text: `Escreva pelo menos ${copy.atLeast}.` });
      playSfx("error");
      return fieldOf("textarea")?.focus();
    }
    setProblem(null);
    if (account.status !== "member") {
      savePackDraft({ packId: initial.packId, title, kind, text });
      setTouched(true);
      saveOnceIn.current = true;
      return setSignIn(true);
    }
    setSaving(true);
    try {
      await savePack({
        packId: initial.packId ?? undefined,
        title: title.trim(),
        mode: kind,
        items: current.map(({ content, hint }) => ({ content, hint })),
      });
      savePackDraft(null);
      playSfx("confetti");
      stage.burst("confetti", { amount: 60 });
      toast(`${title.trim()} está no baú.`);
      onDone();
    } catch (error) {
      setProblem({ field: "save", text: errorText(error) });
      setSaving(false);
    }
  };

  // Signing in was a detour on the way to saving: pick up where it stopped.
  // The ref has to hold this render's `save`, so it is written first.
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  useEffect(() => {
    if (account.status !== "member" || !saveOnceIn.current) return;
    saveOnceIn.current = false;
    void latestSave.current();
  }, [account.status]);

  return (
    <div ref={desk} className="lg:grid lg:grid-cols-2 lg:gap-12">
      <div className="flex flex-col gap-5">
        <div>
          <Segmented
            label="Tipo de pacote"
            value={kind}
            onChange={setKind}
            options={[
              { value: "word", label: "Palavras" },
              { value: "question", label: "Perguntas" },
              { value: "pair", label: "Irmãs" },
              { value: "scale", label: "Escalas" },
              { value: "theme", label: "Temas" },
              { value: "order", label: "Ordens" },
            ]}
            className="max-sm:grid max-sm:grid-cols-2 max-sm:[&>[role=radio]:last-of-type]:col-span-2"
          />
          <p aria-live="polite" className="mt-2 text-base text-sand">
            {copy.modes}
          </p>
        </div>
        <TextField
          label="Nome do pacote"
          name="titulo"
          value={title}
          maxLength={PACK_LIMITS.title}
          counter
          autoComplete="off"
          placeholder="Coisas da firma"
          onChange={(event) => {
            setTitle(event.target.value);
            if (problem?.field === "title") setProblem(null);
          }}
          error={problem?.field === "title" ? problem.text : null}
        />
        <TextArea
          label="A lista"
          value={text}
          spellCheck
          wrap={kind === "question" ? "soft" : "off"}
          placeholder={copy.placeholder}
          onChange={(event) => {
            setText(event.target.value);
            if (problem?.field === "text") setProblem(null);
          }}
          hint={copy.hint}
          error={problem?.field === "text" ? problem.text : null}
          className="h-[38dvh] min-h-52 lg:h-[29dvh]"
        />
      </div>

      <div className="mt-8 lg:mt-0">
        <Preview lines={lines} kind={kind} onFix={goToLine} />
      </div>

      <div className="sticky bottom-0 z-1 -mx-5 mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-ink px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 lg:col-span-2 lg:mx-0 lg:px-0">
        <p aria-live="polite" className="text-base text-sand">
          {problem?.field === "save" ? (
            <span className="font-semibold text-blush">{problem.text}</span>
          ) : good.length === 0 ? (
            "O rascunho fica guardado neste aparelho."
          ) : broken > 0 ? (
            `${broken === 1 ? "1 linha com problema fica" : `${broken} linhas com problema ficam`} de fora.`
          ) : good.length < ENOUGH ? (
            `Com ${ENOUGH} ou mais, a noite rende.`
          ) : (
            "Tudo certo com a lista."
          )}
        </p>
        <Button size="lg" pending={saving} onClick={save} className="w-full px-6 text-2xl sm:w-auto sm:text-3xl">
          {saving
            ? "Guardando"
            : good.length === 0
              ? "Guardar pacote"
              : `Guardar ${good.length} ${good.length === 1 ? copy.one : copy.many}`}
        </Button>
      </div>

      {touched ? (
        <SignInSheet
          open={signIn}
          onOpenChange={setSignIn}
          description="O pacote mora na sua conta, para abrir em qualquer aparelho. O que você escreveu não se perde."
        />
      ) : null}
    </div>
  );
}

function Preview({ lines, kind, onFix }: { lines: PackLine[]; kind: PackKind; onFix: (line: number) => void }) {
  const { empty, second } = COPY[kind];
  return (
    <section aria-labelledby="previa">
      <h2 id="previa" className="display text-2xl">
        Como fica na mesa
      </h2>
      {lines.length === 0 ? (
        <p className="mt-2 text-lg text-sand">
          {empty}
        </p>
      ) : (
        <ol className="paper no-scrollbar mt-3 divide-y-2 divide-dashed divide-paper-deep px-4 lg:max-h-[58dvh] lg:overflow-y-auto">
          {lines.map((line) => (
            <li key={line.line} className="flex gap-3 py-2.5">
              <span className="display w-7 shrink-0 text-right text-xl leading-7 tabular-nums text-ink/65">{line.line}</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className={cn("block font-bold leading-7", kind !== "question" && "text-lg", line.problem && "line-through decoration-2 decoration-tomato-deep")}>
                  {kind === "order" && isOrderKind(line.hint) ? orderText({ kind: line.hint, text: line.content }) : line.content || line.hint}
                </span>
                {line.problem ? (
                  <button
                    type="button"
                    onClick={() => onFix(line.line)}
                    className="min-h-11 text-left font-semibold leading-snug text-tomato-deep underline decoration-2 underline-offset-4"
                  >
                    {line.problem}
                  </button>
                ) : kind === "theme" ? null : (
                  <span className="block leading-snug text-ink/75">
                    {second === null ? (
                      <Poles hint={line.hint} />
                    ) : line.hint ? (
                      <>
                        <span className="font-semibold">{second}:</span> {kind === "order" && isOrderKind(line.hint) ? susOrder(line.hint) : line.hint}
                      </>
                    ) : (
                      "Impostor sem dica"
                    )}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Both ends of a ruler, each behind its number. */
function Poles({ hint }: { hint: string }) {
  const poles = polesOf(hint);
  if (!poles) return null;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
      {[
        { step: 0, text: poles.low, tint: "bg-mint-deep" },
        { step: 10, text: poles.high, tint: "bg-tomato-deep" },
      ].map(({ step, text, tint }) => (
        <span key={step} className="flex min-w-0 items-baseline gap-1.5">
          <span className={cn("display min-w-6 shrink-0 rounded-md px-1 text-center text-lg leading-6 text-paper tabular-nums", tint)}>{step}</span>
          <span className="min-w-0">{text}</span>
        </span>
      ))}
    </span>
  );
}
