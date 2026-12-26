"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { playSfx } from "@/director/audio";
import { stage } from "@/stage";
import { Button, IconButton, Segmented, Sheet, TextField } from "@/ui";
import { toast } from "@/ui/toast";
import { checkCredentials, describeAuthError, MIN_PASSWORD, type AuthFlow, type AuthProblem } from "./authErrors";
import { carryIdentityToNewAccount } from "./useAccount";

const TIMEOUT_MS = 15_000;

/** The socket waits forever when it is offline; a form should not. */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

export function SignInSheet({
  open,
  onOpenChange,
  description = "Jogar não pede cadastro. Com conta, seus pacotes e seu histórico aparecem em qualquer aparelho.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description?: string;
}) {
  const { signIn } = useAuthActions();
  const pathname = usePathname();
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [flow, setFlow] = useState<AuthFlow>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState<"google" | "password" | null>(null);
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  // Coming back from Google with the browser's back button restores this page
  // as it was, spinner included.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  const fail = (next: AuthProblem) => {
    setProblem(next);
    playSfx("error");
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      form.current?.animate({ translate: ["0", "-9px", "8px", "-5px", "3px", "0"] }, { duration: 360, easing: "ease-out" });
    }
    if (next.field) form.current?.querySelector<HTMLInputElement>(`[name="${next.field}"]`)?.focus();
  };

  const withGoogle = async () => {
    setBusy("google");
    setProblem(null);
    try {
      await withTimeout(signIn("google", { redirectTo: window.location.pathname + window.location.search }));
      // The browser is leaving for Google: keep the button busy until it does.
    } catch {
      setBusy(null);
      fail({ field: null, text: "O Google não respondeu. Tente de novo ou use e-mail e senha." });
    }
  };

  const withPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    // Some password managers fill the inputs without telling React.
    const data = new FormData(event.currentTarget);
    const typedEmail = String(data.get("email") ?? "").trim();
    const typedPassword = String(data.get("password") ?? "");
    setEmail(typedEmail);
    setPassword(typedPassword);

    const invalid = checkCredentials(flow, typedEmail, typedPassword);
    if (invalid) return fail(invalid);

    setBusy("password");
    setProblem(null);
    carryIdentityToNewAccount(flow === "signUp");
    const attempt = (address: string) => withTimeout(signIn("password", { email: address, password: typedPassword, flow }));
    const lower = typedEmail.toLowerCase();
    try {
      if (flow === "signUp") await attempt(lower);
      else {
        // Accounts from before the remake kept the e-mail exactly as typed.
        await attempt(typedEmail).catch((error: unknown) => {
          if (lower === typedEmail) throw error;
          return attempt(lower);
        });
      }
      onOpenChange(false);
      setPassword("");
      setVisible(false);
      playSfx("confetti");
      stage.burst("confetti", { amount: 70 });
      toast(flow === "signUp" ? "Conta criada. O camarim é seu." : "Que bom ver você de volta.");
    } catch (error) {
      carryIdentityToNewAccount(false);
      fail(describeAuthError(flow, error));
    } finally {
      setBusy(null);
    }
  };

  const change = (next: AuthFlow) => {
    setFlow(next);
    setProblem(null);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Entrar no camarim"
      description={description}
      footer={
        <Button type="submit" form={formId} size="lg" className="w-full" pending={busy === "password"} disabled={busy === "google"}>
          {flow === "signUp" ? "Criar conta" : "Entrar"}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-2">
        <Button tone="paper" className="w-full" icon={<GoogleMark />} pending={busy === "google"} disabled={busy === "password"} onClick={withGoogle}>
          {busy === "google" ? "Abrindo o Google" : "Continuar com Google"}
        </Button>

        <Segmented
          label="Entrar ou criar conta com e-mail"
          value={flow}
          onChange={change}
          disabled={busy !== null}
          options={[
            { value: "signIn", label: "Já tenho conta" },
            { value: "signUp", label: "Criar conta" },
          ]}
        />

        <form id={formId} ref={form} onSubmit={withPassword} noValidate className="flex flex-col gap-4">
          <TextField
            label="E-mail"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={problem?.field === "email" ? problem.text : null}
          />
          <div className="relative">
            <TextField
              label="Senha"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete={flow === "signUp" ? "new-password" : "current-password"}
              minLength={flow === "signUp" ? MIN_PASSWORD : undefined}
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              className="pr-14"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              hint={flow === "signUp" ? `Pelo menos ${MIN_PASSWORD} letras ou números.` : undefined}
              error={problem?.field === "password" ? problem.text : null}
            />
            {/* Label plus gap in TextField, then centred on the input. */}
            <IconButton
              label={visible ? "Esconder a senha" : "Mostrar a senha"}
              aria-pressed={visible}
              onClick={() => setVisible((now) => !now)}
              className="absolute right-1 top-[2.125rem] bg-transparent text-ink/70 shadow-none hover:bg-ink/10 hover:text-ink"
            >
              {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </IconButton>
          </div>

          {problem && !problem.field ? (
            <div role="alert" className="text-base">
              <p className="font-semibold text-blush">{problem.text}</p>
              {problem.switchTo ? (
                <button
                  type="button"
                  onClick={() => change(problem.switchTo!)}
                  className="min-h-11 font-semibold underline decoration-tungsten decoration-2 underline-offset-4"
                >
                  {problem.switchTo === "signUp" ? "Criar conta com esse e-mail" : "Entrar com esse e-mail"}
                </button>
              ) : null}
            </div>
          ) : null}
        </form>

        {pathname === "/profile" ? null : (
          <p className="text-base text-sand">
            Sem conta também dá:{" "}
            <Link
              href="/profile"
              onClick={() => onOpenChange(false)}
              className="inline-flex min-h-11 items-center font-semibold text-paper underline decoration-tungsten decoration-2 underline-offset-4"
            >
              trocar nome e boneco
            </Link>
          </p>
        )}
      </div>
    </Sheet>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5">
      <path fill="#4285F4" d="M23.5 12.27c0-.82-.07-1.6-.21-2.36H12v4.47h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.73Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.87-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.72-4.96H1.28v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.27a7.2 7.2 0 0 1 0-4.55V6.62h-4a12 12 0 0 0 0 10.76l4-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  );
}
