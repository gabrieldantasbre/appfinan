import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import {
  authEnabled, authRequest, AuthRequestError, nativeAuth, readAuthSecret, readAuthSession, type AuthSession,
} from "../lib/auth-client";

const savedTokenKey = "finan.auth.session.v1";
const secureOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

interface AuthContextValue {
  enabled: boolean;
  ready: boolean;
  session: AuthSession | null;
  connectionError: string;
  checkSession: () => Promise<void>;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  register: (email: string, password: string) => Promise<string>;
  recover: (email: string, recoveryCode: string, password: string) => Promise<string>;
  logout: () => Promise<void>;
  deleteLoginAccount: (password: string, eraseProfileData: () => Promise<void>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ ready: boolean; session: AuthSession | null; connectionError: string }>({
    ready: !authEnabled, session: null, connectionError: "",
  });
  const token = useRef<string | null>(null);
  const revision = useRef(0);
  const changingSession = useRef(false);

  const checkSession = useCallback(async () => {
    if (!authEnabled || changingSession.current) return;
    const currentRevision = ++revision.current;
    try {
      const credential = nativeAuth ? token.current ?? await SecureStore.getItemAsync(savedTokenKey, secureOptions) : null;
      if (revision.current !== currentRevision) return;
      if (nativeAuth && !credential) {
        setState({ ready: true, session: null, connectionError: "" });
        return;
      }
      const session = readAuthSession(await authRequest("session", undefined, credential));
      if (revision.current !== currentRevision) return;
      token.current = credential;
      setState({ ready: true, session, connectionError: "" });
    } catch (cause) {
      if (revision.current !== currentRevision) return;
      if (cause instanceof AuthRequestError && cause.status === 401) {
        token.current = null;
        setState({ ready: true, session: null, connectionError: "" });
        if (nativeAuth) await SecureStore.deleteItemAsync(savedTokenKey, secureOptions).catch(() => undefined);
        return;
      }
      const connectionError = cause instanceof Error ? cause.message : "Não foi possível conferir a sessão.";
      setState((current) => ({ ready: true, session: current.session, connectionError }));
    }
  }, []);

  useEffect(() => {
    const bootstrap = setTimeout(() => void checkSession(), 0);
    return () => clearTimeout(bootstrap);
  }, [checkSession]);

  const expiresAt = state.session?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const refresh = () => {
      if (Date.now() < expiresAt) { void checkSession(); return; }
      ++revision.current;
      token.current = null;
      setState({ ready: true, session: null, connectionError: "Sua sessão terminou. Entre novamente." });
      if (nativeAuth) void SecureStore.deleteItemAsync(savedTokenKey, secureOptions).catch(() => undefined);
    };
    const interval = setInterval(() => { if (AppState.currentState === "active" || !nativeAuth) refresh(); }, 60_000);
    const appState = AppState.addEventListener("change", (status) => { if (status === "active") refresh(); });
    return () => { clearInterval(interval); appState.remove(); };
  }, [checkSession, expiresAt]);

  async function login(email: string, password: string, remember: boolean) {
    if (changingSession.current) return;
    changingSession.current = true;
    ++revision.current;
    try {
      const response = await authRequest("login", { email, password, remember });
      const session = readAuthSession(response);
      const credential = nativeAuth ? readAuthSecret(response, "token") : null;
      if (credential) {
        try {
          if (remember) await SecureStore.setItemAsync(savedTokenKey, credential, secureOptions);
          else await SecureStore.deleteItemAsync(savedTokenKey, secureOptions);
        } catch {
          await authRequest("logout", {}, credential).catch(() => undefined);
          throw new Error("Não foi possível guardar a sessão neste aparelho.");
        }
      }
      token.current = credential;
      setState({ ready: true, session, connectionError: "" });
    } finally { changingSession.current = false; }
  }

  async function logout() {
    if (changingSession.current) return;
    changingSession.current = true;
    ++revision.current;
    try {
      await authRequest("logout", {}, token.current);
      token.current = null;
      if (nativeAuth) await SecureStore.deleteItemAsync(savedTokenKey, secureOptions).catch(() => undefined);
      setState({ ready: true, session: null, connectionError: "" });
    } finally { changingSession.current = false; }
  }

  async function deleteLoginAccount(password: string, eraseProfileData: () => Promise<void>) {
    if (changingSession.current || !state.session) throw new Error("Sua sessão terminou. Entre novamente.");
    changingSession.current = true;
    ++revision.current;
    try {
      await authRequest("delete-account", { password }, token.current);
      let connectionError = "";
      try {
        await eraseProfileData();
      } catch {
        connectionError = "A conta foi excluída, mas não foi possível apagar os dados locais deste dispositivo.";
      } finally {
        token.current = null;
        if (nativeAuth) await SecureStore.deleteItemAsync(savedTokenKey, secureOptions).catch(() => undefined);
        setState({ ready: true, session: null, connectionError });
      }
    } finally { changingSession.current = false; }
  }

  return (
    <AuthContext.Provider value={{
      enabled: authEnabled, ...state, checkSession, login, logout, deleteLoginAccount,
      register: async (email, password) => readAuthSecret(await authRequest("register", { email, password }), "recoveryCode"),
      recover: async (email, recoveryCode, password) => readAuthSecret(await authRequest("recover", { email, recoveryCode, password }), "recoveryCode"),
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw Error("AuthProvider ausente.");
  return context;
}
