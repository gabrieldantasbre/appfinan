import { plannerAnswer } from "./planner.ts";
import type { FinanceData } from "../../types";
import { isISODate } from "../dates.ts";
import { newId } from "../finance.ts";
import {
  canUseDraft, clarifyDraft, executeProposal, prepareProposal, proposalConflict, resolveDraft, revertProposal, reviseDraft,
} from "./actions.ts";
import type { AiIntent } from "./intent.ts";
import { chatIntent, clarifyChoices, nextQuestions, readContext, smallTalk, spokenText } from "./conversation.ts";
import { READ_TOOLS, runInvestmentSimulation, runReadTool } from "./read.ts";
import { quickReplies } from "./quick-replies.ts";
import { containsPrivateCredential, normalizePermissions, safeChatText } from "./storage.ts";
import {
  AI_LIMITS, AI_PERMISSIONS, EMPTY_AI_STATE, hasAiPermission,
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
    text: proposal.status === "pending" ? "Preparei a proposta. Está tudo certo? Confira os dados antes de confirmar." :
      proposal.notice === "Selecione a conta." ? "Qual conta você usou? Pode escrever o nome aqui." :
      proposal.notice === "Selecione uma categoria ativa." ? "Em qual categoria esse lançamento entra?" :
      proposal.notice === "Informe um valor válido, maior que zero." ? "Qual é o valor em reais?" :
      "Falta um detalhe para eu preparar a proposta. " + (proposal.notice ?? "Confira os campos abaixo."),
  });
}

function cleanedCard(card: AiCard): AiCard {
  return {
    title: safeChatText(card.title.slice(0, 150)),
    text: safeChatText(card.text.slice(0, 800)),
    ...(card.summary && {summary:{
      before:safeChatText(card.summary.before.slice(0,180)), cents:card.summary.cents,
      after:safeChatText(card.summary.after.slice(0,240)),
    }}),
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
  const last = state.conversations.find(c => c.id === activeId)?.messages.at(-1);
  const previous = last?.card && last.permission && hasAiPermission(state.permissions,last.permission) &&
    !last.required?.some(id => !hasAiPermission(state.permissions,id)) ? last.context : undefined;
  state = appendMessage(state, { role: "user", text, time });
  const q = spokenText(text);
  const social = smallTalk(q);
  if (social) return reply(social.text,undefined,undefined,undefined,social.choices);
  const planning = previous?.topic === "free" && /^(?:por que|pq|por que caiu|o que mudou|me explica melhor)$/.test(q)
    ? "por que meu saldo livre mudou" : q;
  const answer = plannerAnswer(planning, data, state.permissions, today);
  const free = answer?.card && answer.permission === "balance" ? {topic:"free" as const, month:today.slice(0,7)} : undefined;
  if (answer) return appendMessage(state, {
    role:"assistant", time, text:answer.notice ?? "", permission:answer.permission, required:answer.required,
    ...(answer.card && { card:cleanedCard(answer.card), context:free, choices:nextQuestions(free) ?? [
      {label:"Livre hoje",text:"Quanto posso gastar hoje?"},
      {label:"Esta semana",text:"Quais contas vencem nesta semana?"},
      {label:"Orçamentos",text:"Como estão meus orçamentos?"},
    ] }),
  });
  const awaitingName = (previous?.topic === "get_balance" || previous?.topic === "analyze_expenses") &&
    !!previous.query && !last?.card?.summary;
  const intent = chatIntent(q === "como estao meus gastos comparados ao mes anterior"
    ? "Compare meus gastos com o mês passado" : text, today, previous, awaitingName);

  if (intent.kind === "simulation") return reply("", cleanedCard(runInvestmentSimulation(intent)));
  if (intent.kind === "read") {
    const permission = READ_TOOLS[intent.tool].permission;
    const required = [permission];
    if (intent.tool === "analyze_expenses" && intent.query) required.push("categories");
    if (intent.tool === "get_invoices" && intent.details) required.push("transactions");
    const denied = required.find(id => !hasAiPermission(state.permissions,id));
    if (denied) {
      const label = AI_PERMISSIONS.find(p => p.id === denied)?.label;
      return reply("Ative o acesso “" + label + "” em Ajustes para eu conferir isso nos seus registros.", undefined, denied);
    }
    const month = isISODate(`${command.month}-01`) ? command.month : today.slice(0, 7);
    const result = runReadTool(intent, { data, today, month });
    const card = cleanedCard(result);
    const context = readContext(intent,result.contextMonth ?? month,today);
    const choices = nextQuestions(context) ?? quickReplies(intent,text,today);
    return appendMessage(state,{role:"assistant",time,text:"",card,permission,required,context,
      exportable:intent.tool === "generate_report" && Boolean(card.rows?.length),
      ...(choices.length && {choices})});
  }

  if (intent.kind === "education" || intent.kind === "clarify" || intent.kind === "unsupported") {
    const pending = state.proposals.find((item) => item.id === last?.proposalId && item.conversationId === activeId && item.status === "missing");
    if (pending && canUseDraft(state.permissions, pending.draft)) {
      const fields = clarifyDraft(data, pending.draft, text);
      if (fields) return attachProposal(state, prepareProposal(data, activeId, reviseDraft(data, pending.draft, fields), now));
    }
    if (intent.kind === "unsupported" && intent.unmatched) {
      return reply(intent.text,undefined,undefined,undefined,clarifyChoices);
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
          message.card && message.permission && (!hasAiPermission(permissions, message.permission) ||
            message.required?.some(id => !hasAiPermission(permissions, id)))
            ? { ...message, card: undefined, context:undefined, choices: undefined, text: "Acesso a esta consulta foi revogado." }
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
