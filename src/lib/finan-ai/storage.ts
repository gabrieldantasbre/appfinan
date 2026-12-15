import { isISODate } from "../dates.ts";
import { AI_LIMITS, AI_PERMISSIONS, CHAT_TOPICS, type AiPermissions, type FinanAIState } from "./types.ts";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string =>
  typeof value === "string" && value.length <= limit;
const optional = <T>(value: unknown, guard: (item: unknown) => item is T) =>
  value === undefined || guard(value);
const identifier = (value: unknown): value is string => text(value, 100) && value.trim().length > 0;
const timestamp = (value: unknown): value is string => text(value, 24) &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const number = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);
const proposalStatus = (value: unknown) =>
  ["missing", "pending", "executed", "cancelled", "expired", "failed", "reverted"].some((status) => status === value);
const grant = (value: unknown): value is string => AI_PERMISSIONS.some(({ id }) => id === value);
const isoDate = (value: unknown): value is string => typeof value === "string" && isISODate(value);
const transactionStatus = (value: unknown): value is "paid" | "pending" => value === "paid" || value === "pending";
const snapshot = (value: unknown): value is string => text(value, 2000);

export function normalizePermissions(mode: unknown, grants: unknown): AiPermissions {
  if ((mode !== "read" && mode !== "assisted") || !Array.isArray(grants)) return { mode: "disabled", grants: [] };
  return {
    mode,
    grants: AI_PERMISSIONS.filter((item) => grants.includes(item.id) &&
      (mode === "assisted" || item.mode === "read")).map((item) => item.id),
  };
}

export function containsPrivateCredential(value: string) {
  const words = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return /(?:^|\D)(?:\d[ -]?){13,19}(?!\d)/.test(value) ||
    /\b(?:sk|ghp|gho|xox[bpa])-?_[a-z0-9_-]{12,}|\bsk-[a-z0-9_-]{12,}/i.test(value) ||
    /\b(?:cvv|pin|senha|token|codigo de (?:seguranca|verificacao|autenticacao))\s*(?:[:=]|e\b)\s*\S/.test(words);
}

export function safeChatText(value: string) {
  return containsPrivateCredential(value) ? "Conteúdo sensível omitido" : value;
}

function validCard(value: unknown) {
  return record(value) && text(value.title, 150) && text(value.text, 800) &&
    (value.summary === undefined || (record(value.summary) && text(value.summary.before, 180) &&
      number(value.summary.cents) && text(value.summary.after, 240))) &&
    (value.rows === undefined || (Array.isArray(value.rows) && value.rows.length <= AI_LIMITS.rows &&
      value.rows.every((row) => record(row) && text(row.label, 160) &&
        optional(row.value, (item): item is string => text(item, 220)) && optional(row.cents, number))));
}

function validContext(value: unknown) {
  if (!record(value) || !CHAT_TOPICS.some(topic => topic === value.topic) ||
    !text(value.month, 7) || !isISODate(value.month + "-01")) return false;
  if (value.topic === "simulate_purchase") return number(value.amountCents) && value.amountCents > 0 &&
    number(value.installments) && value.installments > 0;
  return (value.query === undefined || (text(value.query, AI_LIMITS.input) && !containsPrivateCredential(value.query))) &&
    (value.details === undefined || typeof value.details === "boolean");
}

function validMessage(value: unknown) {
  return record(value) && identifier(value.id) && (value.role === "user" || value.role === "assistant") &&
    text(value.text, 1200) && timestamp(value.time) && optional(value.proposalId, identifier) &&
    (value.required === undefined || (Array.isArray(value.required) && value.required.every(grant))) &&
    optional(value.permission, grant) && (value.exportable === undefined || typeof value.exportable === "boolean") &&
    (value.card === undefined || validCard(value.card)) &&
    (value.context === undefined || (value.role === "assistant" && !!value.card && grant(value.permission) && validContext(value.context))) &&
    (value.choices === undefined || (value.role === "assistant" && Array.isArray(value.choices) &&
      value.choices.length <= AI_LIMITS.choices && value.choices.every((choice) => record(choice) &&
        text(choice.label, 90) && choice.label.trim().length > 0 && text(choice.text, AI_LIMITS.input) &&
        choice.text.trim().length > 0 && !containsPrivateCredential(choice.text) && !containsPrivateCredential(choice.label))));
}

function validConversation(value: unknown) {
  return record(value) && identifier(value.id) && text(value.title, 55) &&
    Array.isArray(value.messages) && value.messages.length <= AI_LIMITS.messages && value.messages.every(validMessage);
}

function validDraft(value: unknown) {
  if (!record(value) || !optional(value.amountCents, number)) return false;
  if (value.kind === "budget") return true;
  if (value.kind === "goal") return value.name === undefined || text(value.name, 60);
  return value.kind === "transaction" && (value.type === "income" || value.type === "expense" || value.type === "transfer") &&
    (value.operation === "create" || value.operation === "edit" || value.operation === "delete") &&
    (value.description === undefined || text(value.description, 100)) && optional(value.date, isoDate) &&
    optional(value.accountId, identifier) && optional(value.destinationAccountId, identifier) &&
    optional(value.category, identifier) && optional(value.status, transactionStatus) && optional(value.transactionId, identifier);
}

function validProposal(value: unknown) {
  return record(value) && identifier(value.id) && identifier(value.conversationId) && validDraft(value.draft) &&
    proposalStatus(value.status) && timestamp(value.createdAt) && timestamp(value.expiresAt) &&
    (value.risk === 2 || value.risk === 3) && typeof value.duplicate === "boolean" &&
    text(value.revision, 4000) && optional(value.before, snapshot) && optional(value.after, snapshot) &&
    optional(value.confirmedAt, timestamp) && (value.notice === undefined || text(value.notice, 400));
}

function validAudit(value: unknown) {
  return record(value) && identifier(value.id) && timestamp(value.time) && text(value.label, 160) &&
    optional(value.proposalId, identifier) && (value.result === undefined || proposalStatus(value.result));
}

// Dados do assistente são opcionais em instalações antigas. Um envelope inválido
// não recebe permissões e não impede a abertura dos registros financeiros.
export function decodeFinanAIState(value: unknown): FinanAIState | undefined {
  if (!record(value) || value.version !== 1 ||
    !Array.isArray(value.conversations) || value.conversations.length > AI_LIMITS.conversations ||
    !value.conversations.every(validConversation) ||
    !Array.isArray(value.proposals) || value.proposals.length > AI_LIMITS.proposals || !value.proposals.every(validProposal) ||
    !Array.isArray(value.activity) || value.activity.length > AI_LIMITS.activity || !value.activity.every(validAudit) ||
    !record(value.permissions) || (value.activeId !== null && !identifier(value.activeId))) return undefined;
  const state = value as unknown as FinanAIState;
  const conversationIds = new Set(state.conversations.map(({ id }) => id));
  if (conversationIds.size !== state.conversations.length ||
    new Set(state.proposals.map(({ id }) => id)).size !== state.proposals.length ||
    state.proposals.some(({ conversationId }) => !conversationIds.has(conversationId)) ||
    (state.activeId !== null && !conversationIds.has(state.activeId))) return undefined;
  return {
    version: 1,
    activeId: state.activeId,
    conversations: state.conversations,
    permissions: normalizePermissions(state.permissions.mode, state.permissions.grants),
    proposals: state.proposals,
    activity: state.activity,
  };
}
