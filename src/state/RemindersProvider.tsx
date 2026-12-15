import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { reminderPermission, supportsReminders, syncReminders } from "../lib/mobile-notifications";
import { upcomingReminders } from "../lib/reminders";
import { useAuth } from "./AuthProvider";
import { useFinance } from "./FinanceProvider";

type Permission = Awaited<ReturnType<typeof reminderPermission>>;
const RemindersContext = createContext<{
  permission: Permission | null;
  error: string;
  refresh: () => void;
} | null>(null);

export function RemindersProvider({ children }: { children: ReactNode }) {
  const { data, ready, demo, today, loadError } = useFinance();
  const auth = useAuth();
  const signedOut = auth.enabled && !auth.session;
  const { appointments, payments } = data.settings.reminders;
  const reminderData = appointments || payments || data.settings.reminders.smart?.length ? data : null;
  const [permission, setPermission] = useState<Permission | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!supportsReminders) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setRevision((current) => current + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!supportsReminders || !auth.ready || (!ready && !loadError) || demo) return;
    let current = true;
    const isCurrent = () => current;
    async function sync() {
      try {
        const status = await reminderPermission();
        if (!current) return;
        setPermission(status);
        const reminders = status === "granted" && reminderData && !signedOut && !loadError
          ? upcomingReminders(reminderData, new Date()) : [];
        await syncReminders(reminders, isCurrent);
        if (current) setError("");
      } catch {
        if (current) setError("Não foi possível atualizar os lembretes neste aparelho.");
      }
    }
    void sync();
    return () => { current = false; };
  }, [auth.ready, ready, loadError, demo, reminderData, signedOut, today, revision]);

  return (
    <RemindersContext.Provider value={{ permission, error, refresh: () => setRevision((current) => current + 1) }}>
      {children}
    </RemindersContext.Provider>
  );
}

export function useReminders() {
  const context = useContext(RemindersContext);
  if (!context) throw new Error("RemindersProvider ausente.");
  return context;
}
