import { createContext, useContext, useState, type ReactNode } from "react";
import {
  EMPTY_AI_STATE,
  type AiCommand, type AiDraftFields, type AiMode, type FinanAIState,
} from "../lib/finan-ai/types";
import { useFinance } from "./FinanceProvider";

export { AI_PERMISSIONS } from "../lib/finan-ai/types";

interface FinanAIContextValue {
  ready: boolean;
  state: FinanAIState;
  busy: boolean;
  error: string;
  send: (text: string) => Promise<void>;
  newConversation: () => Promise<void>;
  selectConversation: (id: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  setPermissions: (mode: AiMode, grants: string[]) => Promise<void>;
  confirm: (proposalId: string) => Promise<void>;
  cancel: (proposalId: string) => Promise<void>;
  revise: (proposalId: string, fields: AiDraftFields) => Promise<void>;
  undo: (proposalId: string) => Promise<void>;
}

const FinanAIContext = createContext<FinanAIContextValue | null>(null);

export function FinanAIProvider({ children }: { children: ReactNode }) {
  const { data, ready, month, dispatchFinanAI } = useFinance();
  const [requests, setRequests] = useState(0);
  const [error, setError] = useState("");

  async function dispatch(command: AiCommand) {
    setError("");
    setRequests((current) => current + 1);
    try {
      await dispatchFinanAI(command);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente.");
    } finally {
      setRequests((current) => current - 1);
    }
  }

  return (
    <FinanAIContext.Provider value={{
      ready,
      state: data.finanAI ?? EMPTY_AI_STATE,
      busy: requests > 0,
      error,
      send: (text) => dispatch({ type: "send", text, month }),
      newConversation: () => dispatch({ type: "new" }),
      selectConversation: (id) => dispatch({ type: "select", id }),
      deleteConversation: (id) => dispatch({ type: "remove", id }),
      clearHistory: () => dispatch({ type: "clear" }),
      setPermissions: (mode, grants) => dispatch({ type: "permissions", mode, grants }),
      confirm: (id) => dispatch({ type: "confirm", id }),
      cancel: (id) => dispatch({ type: "cancel", id }),
      revise: (id, fields) => dispatch({ type: "revise", id, fields }),
      undo: (id) => dispatch({ type: "undo", id }),
    }}>
      {children}
    </FinanAIContext.Provider>
  );
}

export function useFinanAI() {
  const context = useContext(FinanAIContext);
  if (!context) throw new Error("FinanAIProvider ausente.");
  return context;
}
