export type AuthFlow = "signIn" | "signUp";
export type AuthField = "email" | "password";
export type AuthProblem = { text: string; field: AuthField | null; /** Offer the other tab. */ switchTo?: AuthFlow };

export const MIN_PASSWORD = 8;

export function checkCredentials(flow: AuthFlow, email: string, password: string): AuthProblem | null {
  if (!email) return { field: "email", text: "Faltou o e-mail." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { field: "email", text: "Esse e-mail parece incompleto. Confira o que vem depois do @." };
  if (!password) return { field: "password", text: "Faltou a senha." };
  if (flow === "signUp" && password.length < MIN_PASSWORD) {
    const missing = MIN_PASSWORD - password.length;
    return { field: "password", text: `Senha curta demais. ${missing === 1 ? "Falta 1 letra ou número" : `Faltam ${missing} letras ou números`}.` };
  }
  return null;
}

/**
 * The server only names the cause in development; in production every failure
 * reads "Server Error". The fallbacks have to help without knowing the reason.
 */
export function describeAuthError(flow: AuthFlow, error: unknown): AuthProblem {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "timeout" || /fetch|network|connection/i.test(message)) {
    return { field: null, text: "A conexão não respondeu. Confira a internet e tente de novo." };
  }
  if (message.includes("TooManyFailedAttempts")) {
    return { field: null, text: "Muitas tentativas seguidas. Espere uns minutos e tente de novo." };
  }
  if (flow === "signUp") {
    return { field: null, text: "Não deu para criar a conta. Esse e-mail pode já ter uma.", switchTo: "signIn" };
  }
  if (message.includes("InvalidSecret")) {
    return { field: "password", text: "A senha não bate. Confira e tente de novo." };
  }
  return { field: null, text: "E-mail e senha não batem com nenhuma conta.", switchTo: "signUp" };
}
