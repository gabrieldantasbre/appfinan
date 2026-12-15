import type { TransactionStatus, TransactionType } from "../../types";

export type AiMode = "disabled" | "read" | "assisted";

export const AI_PERMISSIONS = [
  { id: "balance", label: "Consultar saldos", mode: "read" },
  { id: "accounts", label: "Consultar contas", mode: "read" },
  { id: "transactions", label: "Consultar lançamentos e análises", mode: "read" },
  { id: "cards", label: "Consultar cartões", mode: "read" },
  { id: "invoices", label: "Consultar faturas", mode: "read" },
  { id: "categories", label: "Consultar categorias", mode: "read" },
  { id: "goals", label: "Consultar metas", mode: "read" },
  { id: "budget", label: "Consultar limite mensal", mode: "read" },
  { id: "investments", label: "Consultar investimentos", mode: "read" },
  { id: "reports", label: "Gerar e exportar relatórios mensais", mode: "read" },
  { id: "create-transaction", label: "Preparar receitas, despesas e transferências internas", mode: "assisted" },
  { id: "edit-transaction", label: "Preparar correções de valor", mode: "assisted" },
  { id: "delete-transaction", label: "Preparar exclusão de um lançamento", mode: "assisted" },
  { id: "create-goal", label: "Preparar novas metas", mode: "assisted" },
  { id: "set-budget", label: "Preparar alteração do limite mensal", mode: "assisted" },
] as const satisfies readonly { id: string; label: string; mode: Exclude<AiMode, "disabled"> }[];

export interface AiPermissions {
  mode: AiMode;
  grants: string[];
}

export interface AiCard {
  title: string;
  text: string;
  summary?: { before: string; cents: number; after: string };
  rows?: { label: string; value?: string; cents?: number }[];
}

export interface AiQuickReply {
  label: string;
  text: string;
}

export const CHAT_TOPICS = [
  "analyze_expenses", "analyze_income", "analyze_cash_flow", "compare_periods", "spending_changes",
  "get_invoices", "get_balance", "get_transactions", "get_upcoming", "get_budgets", "forecast_balance",
  "generate_report", "simulate_purchase", "free",
] as const;

// Somente consultas. Uma continuação nunca pode representar autorização ou escrita.
export type AiContext = {
  month: string;
} & (
  | { topic: "simulate_purchase"; amountCents: number; installments: number }
  | { topic: Exclude<typeof CHAT_TOPICS[number], "simulate_purchase">; query?: string; details?: boolean }
);

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  card?: AiCard;
  permission?: string;
  required?: string[];
  exportable?: boolean;
  proposalId?: string;
  choices?: AiQuickReply[];
  context?: AiContext;
}

export interface AiConversation {
  id: string;
  title: string;
  messages: AiMessage[];
}

export type AiDraft =
  | {
      kind: "transaction";
      type: TransactionType;
      operation: "create" | "edit" | "delete";
      description?: string;
      amountCents?: number;
      date?: string;
      accountId?: string;
      destinationAccountId?: string;
      category?: string;
      status?: TransactionStatus;
      transactionId?: string;
    }
  | { kind: "goal"; name?: string; amountCents?: number }
  | { kind: "budget"; amountCents?: number };

export type AiDraftFields = Partial<{
  amountCents: number;
  description: string;
  date: string;
  accountId: string;
  destinationAccountId: string;
  category: string;
  status: TransactionStatus;
  name: string;
}>;

export type AiProposalStatus = "missing" | "pending" | "executed" | "cancelled" | "expired" | "failed" | "reverted";

export interface AiProposal {
  id: string;
  conversationId: string;
  draft: AiDraft;
  status: AiProposalStatus;
  createdAt: string;
  expiresAt: string;
  risk: 2 | 3;
  duplicate: boolean;
  revision: string;
  before?: string;
  after?: string;
  confirmedAt?: string;
  notice?: string;
}

export interface AiAuditEvent {
  id: string;
  time: string;
  label: string;
  proposalId?: string;
  result?: AiProposalStatus;
}

export interface FinanAIState {
  version: 1;
  activeId: string | null;
  conversations: AiConversation[];
  permissions: AiPermissions;
  proposals: AiProposal[];
  activity: AiAuditEvent[];
}

export type AiCommand =
  | { type: "send"; text: string; month: string }
  | { type: "new" }
  | { type: "select" | "remove" | "confirm" | "cancel" | "undo"; id: string }
  | { type: "clear" }
  | { type: "permissions"; mode: AiMode; grants: string[] }
  | { type: "revise"; id: string; fields: AiDraftFields };

export const AI_LIMITS = {
  input: 600, conversations: 12, messages: 40, proposals: 60, activity: 120, rows: 12, choices: 4,
} as const;

export const EMPTY_AI_STATE: FinanAIState = {
  version: 1,
  activeId: null,
  conversations: [],
  permissions: { mode: "disabled", grants: [] },
  proposals: [],
  activity: [],
};

export function hasAiPermission(permissions: AiPermissions, id: string) {
  const grant = AI_PERMISSIONS.find((item) => item.id === id);
  return Boolean(grant && permissions.mode !== "disabled" &&
    (grant.mode === "read" || permissions.mode === "assisted") && permissions.grants.includes(id));
}
