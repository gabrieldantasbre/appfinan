import type { FinanceData } from "../../types";
import { isISODate } from "../dates.ts";
import { newId } from "../finance.ts";
import {
  canUseDraft, clarifyDraft, executeProposal, prepareProposal, proposalConflict, resolveDraft, revertProposal, reviseDraft,
} from "./actions.ts";
import { parseAiIntent, type AiIntent } from "./intent.ts";
import { READ_TOOLS, runInvestmentSimulation, runReadTool } from "./read.ts";
import { quickReplies } from "./quick-replies.ts";
import { containsPrivateCredential, normalizePermissions, safeChatText } from "./storage.ts";
import {
  AI_LIMITS, EMPTY_AI_STATE, hasAiPermission,
  type AiCard, type AiCommand, type AiConversation, type AiMessage, type AiProposal, type FinanAIState,
} from "./types.ts";

const isOpen = (proposal: AiProposal) => proposal.status === "missing" || proposal.status === "pending";

function audit(state: FinanAIState, time: string, label: string, proposal?: AiProposal): FinanAIState {
  return {
    ...state,
    activity: [{ id: newId(), time, label, ...(proposal && { proposalId: proposal.id, result: proposal.status }) },
      ...state.activity].slice(0, AI_LIMITS.activity),
  };
}

function addConversation(state: FinanAIState): FinanAIState {
  const conversation: AiConversation = { id: newId(), title: "Nova conversa", messages: [] };
  const conversations = [conversation, ...state.conversations].slice(0, AI_LIMITS.conversations);
  const ids = new Set(conversations.map(({ id }) => id));
  return { ...state, activeId: conversation.id, conversations, proposals: state.proposals.filter((item) => ids.has(item.conversationId)) };
}

function appendMessage(state: FinanAIState, message: Omit<AiMessage, "id">): FinanAIState {
  return {
    ...state,
    conversations: state.conversations.map((conversation) => conversation.id !== state.activeId ? conversation : {
      ...conversation,
      title: conversation.messages.length === 1 && message.role === "assistant"
        ? (message.card?.title ?? (message.proposalId ? "Proposta financeira" : "Conversa financeira")).slice(0, 55)
        : conversation.title,
      messages: [...conversation.messages, { ...message, id: newId() }].slice(-AI_LIMITS.messages),
    }),
  };
}

function updateProposal(state: FinanAIState, proposal: AiProposal, time: string, label: string) {
  return audit({ ...state, proposals: state.proposals.map((item) => item.id === proposal.id ? proposal : item) }, time, label, proposal);
}

function attachProposal(state: FinanAIState, proposal: AiProposal) {
  const time = proposal.createdAt;
  for (const existing of state.proposals) {
    if (existing.conversationId === proposal.conversationId && isOpen(existing)) {
      state = updateProposal(state, { ...existing, status: "cancelled", notice: "Proposta substituída." }, time, "Proposta substituída");
    }
  }
  const proposals = [proposal, ...state.proposals].slice(0, AI_LIMITS.proposals);
  const result = audit({ ...state, proposals }, time, "Proposta preparada", proposal);
  return appendMessage(result, {
    role: "assistant", time, proposalId: proposal.id,
    text: proposal.status === "pending" ? "Confira os dados e confirme se quiser aplicar a alteração." : "Complete os dados para preparar a confirmação.",
  });
}

function cleanedCard(card: AiCard): AiCard {
  return {
    title: safeChatText(card.title.slice(0, 150)),
    text: safeChatText(card.text.slice(0, 800)),
    rows: card.rows?.slice(0, AI_LIMITS.rows).map(({ label, value, cents }) => ({
      label: safeChatText(label.slice(0, 160)),
      ...(value !== undefined && { value: safeChatText(value.slice(0, 220)) }),
      ...(Number.isSafeInteger(cents) && { cents }),
    })),
  };
}

function writePermission(intent: AiIntent): string | undefined {
  switch (intent.kind) {
    case "createTransaction": return "create-transaction";
    case "updateTransaction": return "edit-transaction";
    case "deleteTransaction": return "delete-transaction";
    case "createGoal": return "create-goal";
    case "setBudget": return "set-budget";
    default: return undefined;
  }
}

function handleMessage(state: FinanAIState, data: FinanceData, command: Extract<AiCommand, { type: "send" }>, now: Date, today: string) {
  const text = command.text.trim();
  if (!text || text.length > AI_LIMITS.input) throw new Error("Digite uma mensagem de até 600 caracteres.");
  if (containsPrivateCredential(text)) throw new Error("Retire senhas, códigos e números completos de cartão da mensagem.");
  if (!state.activeId) state = addConversation(state);
  const time = now.toISOString();
  const activeId = state.activeId!;
  const reply = (response: string, card?: AiCard, permission?: string, exportable?: boolean, choices?: AiMessage["choices"]) =>
    appendMessage(state, { role: "assistant", text: response, time, card, permission, exportable,
      ...(choices?.length && { choices }) });
  state = appendMessage(state, { role: "user", text, time });
  const intent = parseAiIntent(text, today);

  if (intent.kind === "simulation") return reply("", cleanedCard(runInvestmentSimulation(intent)));
  if (intent.kind === "read") {
    const permission = READ_TOOLS[intent.tool].permission;
    if (!hasAiPermission(state.permissions, permission)) {
      return reply("Ative o acesso correspondente nas permissões do Finan AI para fazer essa consulta.", undefined, permission);
    }
    const month = isISODate(`${command.month}-01`) ? command.month : today.slice(0, 7);
    const card = cleanedCard(runReadTool(intent, { data, today, month }));
    return reply("", card, permission, intent.tool === "generate_report" && Boolean(card.rows?.length), quickReplies(intent, text, today));
  }

  if (intent.kind === "education" || intent.kind === "clarify" || intent.kind === "unsupported") {
    const pending = state.proposals.find((item) => item.conversationId === activeId && item.status === "missing");
    if (pending && canUseDraft(state.permissions, pending.draft)) {
      const fields = clarifyDraft(data, pending.draft, text);
      if (fields) return attachProposal(state, prepareProposal(data, activeId, reviseDraft(data, pending.draft, fields), now));
    }
    const choices = quickReplies(intent, text, today);
    const response = intent.kind === "clarify" && choices.length ? "Qual destas solicitações você quer fazer primeiro?" : intent.text;
    return reply(safeChatText(response.slice(0, 1200)), undefined, undefined, undefined, choices);
  }

  const permission = writePermission(intent);
  if (!permission || !hasAiPermission(state.permissions, permission) ||
    ((intent.kind === "updateTransaction" || intent.kind === "deleteTransaction") && !hasAiPermission(state.permissions, "transactions"))) {
    return reply("Para preparar essa alteração, autorize a ação nos Ajustes do Finan AI. A execução exige confirmação no cartão da proposta.");
  }
  const recent = state.proposals.find((item) => item.conversationId === activeId && item.status === "executed");
  const draft = resolveDraft(intent, data, today, recent);
  if (typeof draft === "string") return reply(draft);
  return attachProposal(state, prepareProposal(data, activeId, draft, now));
}

export function applyFinanAICommand(data: FinanceData, command: AiCommand, now: Date, today: string): FinanceData {
  let state = data.finanAI ?? EMPTY_AI_STATE;
  const time = now.toISOString();
  const withState = (next: FinanAIState, finance = data) => ({ ...finance, finanAI: next });
  for (const proposal of state.proposals) {
    if (isOpen(proposal) && proposal.expiresAt <= time) {
      state = updateProposal(state, { ...proposal, status: "expired", notice: "A proposta expirou. Peça para prepará-la novamente." }, time, "Proposta expirada");
    }
  }

  switch (command.type) {
    case "send": return withState(handleMessage(state, data, command, now, today));
    case "new": return withState(addConversation(state));
    case "select": {
      if (!state.conversations.some((conversation) => conversation.id === command.id)) throw new Error("Conversa indisponível.");
      return withState({ ...state, activeId: command.id });
    }
    case "remove": {
      const conversations = state.conversations.filter((item) => item.id !== command.id);
      return withState(audit({
        ...state, conversations, activeId: state.activeId === command.id ? conversations[0]?.id ?? null : state.activeId,
        proposals: state.proposals.filter((item) => item.conversationId !== command.id),
      }, time, "Conversa e propostas removidas"));
    }
    case "clear":
      return withState(audit({ ...state, activeId: null, conversations: [], proposals: [] }, time, "Histórico de conversas limpo"));
    case "permissions": {
      const permissions = normalizePermissions(command.mode, command.grants);
      if (JSON.stringify(permissions) === JSON.stringify(state.permissions)) return withState(state);
      for (const item of state.proposals) {
        if (isOpen(item) && !canUseDraft(permissions, item.draft)) {
          state = updateProposal(state, { ...item, status: "cancelled", notice: "A permissão foi revogada." }, time, "Proposta cancelada após revogação");
        }
      }
      const conversations = state.conversations.map((conversation) => ({
        ...conversation,
        messages: conversation.messages.map((message) =>
          message.card && message.permission && !hasAiPermission(permissions, message.permission)
            ? { ...message, card: undefined, choices: undefined, text: "Acesso a esta consulta foi revogado." }
            : message),
      }));
      return withState(audit({ ...state, permissions, conversations }, time, "Permissões do Finan AI atualizadas"));
    }
  }

  const proposal = state.proposals.find((item) => item.id === command.id);
  if (!proposal || proposal.conversationId !== state.activeId) throw new Error("Proposta indisponível nesta conversa.");
  if (command.type === "cancel") {
    return withState(isOpen(proposal)
      ? updateProposal(state, { ...proposal, status: "cancelled", notice: "Proposta cancelada." }, time, "Proposta cancelada")
      : state);
  }
  if (command.type === "undo") {
    if (proposal.status !== "executed") return withState(state);
    if (!canUseDraft(state.permissions, proposal.draft)) throw new Error("Ative a permissão correspondente para reverter.");
    const reverted = revertProposal(data, proposal);
    return withState(updateProposal(state, { ...proposal, status: "reverted", notice: "Alteração revertida." }, time, "Alteração revertida"), reverted);
  }
  if (!isOpen(proposal)) return withState(state);
  if (!canUseDraft(state.permissions, proposal.draft)) {
    return withState(updateProposal(state, { ...proposal, status: "cancelled", notice: "A permissão foi revogada." }, time, "Proposta bloqueada por permissão"));
  }
  if (command.type === "revise") {
    const conflict = proposalConflict(data, proposal);
    if (proposal.draft.kind === "transaction" && proposal.draft.operation !== "create" &&
      conflict === "Os dados mudaram. Revise a nova proposta antes de confirmar.") {
      return withState(updateProposal(state, { ...proposal, status: "failed", notice: "O lançamento mudou. Peça uma nova proposta." }, time, "Conflito na proposta"));
    }
    return withState(attachProposal(state, prepareProposal(data, proposal.conversationId, reviseDraft(data, proposal.draft, command.fields), now)));
  }
  if (proposal.status !== "pending") return withState(state);
  const conflict = proposalConflict(data, proposal);
  if (conflict) {
    const failed = updateProposal(state, { ...proposal, status: "failed", notice: conflict }, time, "Conflito na proposta");
    return withState(proposal.draft.kind === "transaction" && proposal.draft.operation !== "create"
      ? failed : attachProposal(failed, prepareProposal(data, proposal.conversationId, proposal.draft, now)));
  }
  try {
    const result = executeProposal(data, proposal);
    const executed = {
      ...proposal, status: "executed" as const, confirmedAt: time, after: result.after, notice: "Alteração registrada no Finan.",
    };
    return withState(updateProposal(state, executed, time, "Proposta confirmada e executada"), result.data);
  } catch {
    return withState(updateProposal(state, { ...proposal, status: "failed", notice: "A alteração não foi registrada." }, time, "Falha na execução"));
  }
}
