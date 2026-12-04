import { Platform } from "react-native";
import { normalizeEmail, validProfileId } from "./auth-validation";

const origin = process.env.EXPO_PUBLIC_FINAN_AUTH_URL?.trim();
export const authEnabled = Boolean(origin);
export const nativeAuth = Platform.OS !== "web";

function authEndpoint() {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    const loopback = __DEV__ && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) return null;
    return url.origin + "/api/auth";
  } catch {
    return null;
  }
}

export type AuthUser = { id: string; email: string };
export type AuthSession = { user: AuthUser; expiresAt: number };
const secretPattern = /^[A-Za-z0-9_-]{43}$/;

export class AuthRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const errorMessages: Record<string, string> = {
  INVALID_CREDENTIALS: "E-mail ou senha incorretos.",
  INVALID_DELETE_PASSWORD: "Senha incorreta.",
  INVALID_RECOVERY: "E-mail ou código de recuperação inválido.",
  REGISTRATION_UNAVAILABLE: "Não foi possível criar a conta com este e-mail. Tente entrar ou recuperar a senha.",
  RATE_LIMITED: "Muitas tentativas. Aguarde um minuto e tente novamente.",
  SESSION_REQUIRED: "Sua sessão terminou. Entre novamente.",
  BAD_INPUT: "Confira os dados preenchidos e tente novamente.",
  ORIGIN_DENIED: "Esta origem web ainda precisa ser autorizada no serviço de autenticação.",
};

export async function authRequest(
  route: "login" | "register" | "recover" | "session" | "logout" | "delete-account",
  data?: Record<string, unknown>,
  token?: string | null,
): Promise<unknown> {
  const endpoint = authEndpoint();
  if (!endpoint) throw new AuthRequestError("Configure a URL do serviço de autenticação do Finan.", 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${endpoint}/${route}`, {
      method: data ? "POST" : "GET", credentials: nativeAuth ? "omit" : "include", redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(data && { "Content-Type": "application/json" }),
        ...(nativeAuth && { "X-Finan-Client": "native" }),
        ...(nativeAuth && token && { Authorization: `Bearer ${token}` }),
      },
      ...(data && { body: JSON.stringify(data) }),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const code = result && typeof result === "object" && "error" in result && typeof result.error === "string" ? result.error : "";
      const message = Object.hasOwn(errorMessages, code) ? errorMessages[code] : "O serviço de autenticação está indisponível.";
      throw new AuthRequestError(message, response.status);
    }
    return result;
  } catch (cause) {
    if (cause instanceof AuthRequestError) throw cause;
    throw new AuthRequestError("Não foi possível conectar ao serviço de autenticação. Confira a conexão e tente novamente.", 0);
  } finally {
    clearTimeout(timer);
  }
}

export function readAuthSession(value: unknown): AuthSession {
  if (typeof value === "object" && value && "user" in value && "expiresAt" in value) {
    const { user, expiresAt } = value;
    if (typeof user === "object" && user && "id" in user && validProfileId(user.id) &&
      "email" in user && typeof user.email === "string" && normalizeEmail(user.email) === user.email &&
      typeof expiresAt === "number" && Number.isSafeInteger(expiresAt) && expiresAt > 0) {
      return { user: { id: user.id, email: user.email }, expiresAt };
    }
  }
  throw new Error("O serviço devolveu uma sessão inválida.");
}

export function readAuthSecret(value: unknown, key: "token" | "recoveryCode") {
  if (typeof value === "object" && value && key in value) {
    const secret = (value as Record<string, unknown>)[key];
    if (typeof secret === "string" && secretPattern.test(secret)) return secret;
  }
  throw new Error("A resposta do serviço de autenticação está incompleta.");
}
