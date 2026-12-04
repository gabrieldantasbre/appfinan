import type { FinanceData, Goal, Transaction } from "../../types";
import { getBank } from "../accounts.ts";
import { categoryLabel, isCategoryArchived } from "../categories.ts";
import { isISODate } from "../dates.ts";
import { MAX_CENTS, newId, parseMoney } from "../finance.ts";
import { saveManualTransaction } from "../transactions.ts";
import type { AiIntent } from "./intent.ts";
import { containsPrivateCredential } from "./storage.ts";
import { hasAiPermission, type AiDraft, type AiDraftFields, type AiPermissions, type AiProposal } from "./types.ts";

const proposalLifetime = 15 * 60 * 1000;
export const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const money = (value?: number): value is number => value !== undefined && Number.isSafeInteger(value) && value > 0 && value <= MAX_CENTS;
const clean = (value: string | undefined, max: number) =>
  value && value.trim().length <= max && !containsPrivateCredential(value) ? value.trim() || undefined : undefined;
const snapshot = (value: object) => JSON.stringify(value, (_key, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
    : item);

function findUnique<T>(items: T[], query: string, labels: (item: T) => string[]) {
  const needle = normalize(query);
  if (!needle) return undefined;
  const exact = items.filter((item) => labels(item).some((label) => normalize(label) === needle));
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  if (needle.length < 3) return undefined;
  const partials = items.filter((item) => labels(item).some((label) => normalize(label).includes(needle)));
  return partials.length === 1 ? partials[0] : undefined;
}

const accountMatch = (data: FinanceData, query: string) =>
  findUnique(data.accounts, query, (item) => [item.name, getBank(item.bankId).name]);

function transactionTarget(data: FinanceData, draft: AiDraft) {
  if (draft.kind !== "transaction" || !draft.transactionId) return undefined;
  return data.transactions.find((item) => item.id === draft.transactionId && !item.source);
}

function isDuplicate(candidate: Transaction, draft: Extract<AiDraft, { kind: "transaction" }>) {
  if (candidate.id === draft.transactionId || candidate.type !== draft.type || candidate.amountCents !== draft.amountCents ||
    candidate.date !== draft.date || candidate.accountId !== draft.accountId) return false;
  if (draft.type === "transfer") return candidate.destinationAccountId === draft.destinationAccountId;
  return normalize(candidate.description) === normalize(draft.description ?? "") || candidate.category === draft.category;
}

function draftFacts(data: FinanceData, draft: AiDraft) {
  if (draft.kind === "budget") {
    const before = String(data.settings.monthlyBudgetCents);
    return { duplicate: false, revision: before, before };
  }
  if (draft.kind === "goal") {
    const duplicates = data.goals.filter((goal) => draft.name && normalize(goal.name) === normalize(draft.name) &&
      goal.targetCents === draft.amountCents);
    return { duplicate: duplicates.length > 0, revision: JSON.stringify([duplicates.length, duplicates.slice(0, 8).map(({ id }) => id)]) };
  }
  const target = transactionTarget(data, draft);
  const before = target && snapshot(target);
  const account = data.accounts.find((item) => item.id === draft.accountId);
  const destination = data.accounts.find((item) => item.id === draft.destinationAccountId);
  const category = data.categories.find((item) => item.id === draft.category);
  const duplicates = draft.operation !== "delete" && money(draft.amountCents)
    ? data.transactions.filter((item) => isDuplicate(item, draft))
    : [];
  return {
    duplicate: duplicates.length > 0,
    revision: JSON.stringify([before, account && [account.id, account.name, account.bankId],
      destination && [destination.id, destination.name, destination.bankId],
      category && [category.id, categoryLabel(category, data.categories), isCategoryArchived(category, data.categories)],
      duplicates.length, duplicates.slice(0, 8).map(({ id }) => id)]),
    before,
  };
}

function missingField(data: FinanceData, draft: AiDraft) {
  if (draft.kind === "goal" && !clean(draft.name, 60)) return "Informe o nome da meta.";
  if (draft.kind === "transaction" && draft.operation === "delete") return transactionTarget(data, draft) ? undefined : "O lançamento deixou de estar disponível.";
  if (!money(draft.amountCents)) return "Informe um valor válido, maior que zero.";
  if (draft.kind !== "transaction") return undefined;
  if (draft.operation === "edit") {
    const found = transactionTarget(data, draft);
    if (!found?.accountId) return "Corrija o lançamento na tela de Lançamentos.";
    return undefined;
  }
  if (!clean(draft.description, 100)) return "Informe a descrição do lançamento.";
  if (!draft.date || !isISODate(draft.date)) return "Informe a data do lançamento.";
  if (!data.accounts.some((item) => item.id === draft.accountId)) return "Selecione a conta.";
  if (draft.type === "transfer") {
    return !data.accounts.some((item) => item.id === draft.destinationAccountId && item.id !== draft.accountId)
      ? "Selecione uma conta de destino diferente da origem." : undefined;
  }
  if (!data.categories.some((item) => item.id === draft.category && item.type === draft.type && !isCategoryArchived(item, data.categories))) {
    return "Selecione uma categoria ativa.";
  }
}

export function canUseDraft(permissions: AiPermissions, draft: AiDraft) {
  if (draft.kind === "goal") return hasAiPermission(permissions, "create-goal");
  if (draft.kind === "budget") return hasAiPermission(permissions, "set-budget");
  if (!hasAiPermission(permissions, `${draft.operation}-transaction`)) return false;
  return draft.operation === "create" || hasAiPermission(permissions, "transactions");
}

function suggestCategory(data: FinanceData, type: "income" | "expense", description: string, query?: string) {
  const active = data.categories.filter((item) => item.type === type && !isCategoryArchived(item, data.categories));
  if (query) return findUnique(active, query, (item) => [item.label, categoryLabel(item, data.categories)])?.id;
  const normalized = normalize(description);
  const suggestions: readonly [RegExp, string][] = type === "income"
    ? [[/\bsalario\b/, "salary"], [/\bfreela|\brenda extra/, "freelance"]]
    : [
        [/\b(mercado|supermercado|feira|alimentacao)\b/, "food"],
        [/\b(uber|combustivel|transporte|onibus)\b/, "transport"],
        [/\b(almoco|jantar|restaurante)\b/, "dining"],
        [/\b(aluguel|condominio|moradia)\b/, "home"],
        [/\b(farmacia|medico|dentista)\b/, "health"],
      ];
  const id = suggestions.find(([pattern]) => pattern.test(normalized))?.[1];
  return (active.find((item) => item.id === id) ?? findUnique(active, normalized, (item) => [item.label]))?.id;
}

function existingDraft(transaction: Transaction, operation: "delete" | "edit", amountCents?: number): AiDraft {
  return {
    kind: "transaction", operation, transactionId: transaction.id, type: transaction.type,
    description: transaction.description, date: transaction.date, accountId: transaction.accountId,
    destinationAccountId: transaction.destinationAccountId, status: transaction.status,
    category: transaction.category, amountCents: operation === "delete" ? transaction.amountCents : amountCents,
  };
}

type WriteIntent = Extract<AiIntent, { kind: "createGoal" | "setBudget" | "createTransaction" | "updateTransaction" | "deleteTransaction" }>;

export function resolveDraft(intent: WriteIntent, data: FinanceData, today: string, recent: AiProposal | undefined): AiDraft | string {
  if (intent.kind === "createGoal") return { kind: "goal", name: clean(intent.name, 60), amountCents: intent.amountCents };
  if (intent.kind === "setBudget") return { kind: "budget", amountCents: intent.amountCents };
  if (intent.kind === "updateTransaction" || intent.kind === "deleteTransaction") {
    const query = normalize(intent.query ?? "");
    const recentId = recent?.draft.kind === "transaction" &&
      (recent.draft.transactionId || `ai:${recent.id}`);
    const selection = query && !/^(?:esse|essa|aquele|aquela|ultimo|ultima|agora)\b/.test(query)
      ? findUnique(data.transactions.filter((item) => !item.source), query, (item) => [item.description])
      : recentId && data.transactions.find((item) => item.id === recentId && !item.source);
    if (!selection) return "Informe uma descrição que identifique um único lançamento, ou escolha o registro na aba Lançamentos.";
    return intent.kind === "deleteTransaction"
      ? existingDraft(selection, "delete")
      : existingDraft(selection, "edit", intent.amountCents);
  }
  const description = clean(intent.description, 100) ?? (intent.type === "transfer" ? "Transferência interna" : undefined);
  return {
    kind: "transaction", operation: "create", type: intent.type, description,
    amountCents: intent.amountCents, date: intent.date ?? today, status: intent.status ?? "pending",
    accountId: intent.accountQuery ? accountMatch(data, intent.accountQuery)?.id : undefined,
    destinationAccountId: intent.destinationQuery ? accountMatch(data, intent.destinationQuery)?.id : undefined,
    category: intent.type === "transfer" ? "transfer" : suggestCategory(data, intent.type, description ?? "", intent.categoryQuery),
  };
}

export function reviseDraft(data: FinanceData, draft: AiDraft, fields: AiDraftFields): AiDraft {
  const amountCents = fields.amountCents === undefined ? draft.amountCents : fields.amountCents;
  if (draft.kind === "budget") return { ...draft, amountCents };
  if (draft.kind === "goal") return { ...draft, amountCents, name: fields.name === undefined ? draft.name : clean(fields.name, 60) };
  if (draft.operation === "delete") return draft;
  if (draft.operation === "edit") return { ...draft, amountCents };
  const description = fields.description === undefined ? draft.description : clean(fields.description, 100);
  return {
    ...draft, description, amountCents,
    date: fields.date === undefined ? draft.date : isISODate(fields.date) ? fields.date : undefined,
    status: fields.status === "paid" || fields.status === "pending" ? fields.status : draft.status,
    accountId: fields.accountId === undefined ? draft.accountId : data.accounts.find((item) => item.id === fields.accountId)?.id,
    destinationAccountId: draft.type !== "transfer" ? undefined : fields.destinationAccountId === undefined
      ? draft.destinationAccountId : data.accounts.find((item) => item.id === fields.destinationAccountId)?.id,
    category: draft.type === "transfer" ? "transfer" : fields.category === undefined ? draft.category
      : data.categories.find((item) => item.id === fields.category)?.id,
  };
}

export function clarifyDraft(data: FinanceData, draft: AiDraft, text: string): AiDraftFields | undefined {
  if (!money(draft.amountCents) && /^\s*(?:R\$\s*)?[\d.,]+(?:\s*reais)?\s*$/i.test(text)) {
    const amountCents = parseMoney(text.replace(/^r\$/i, "R$").replace(/\s+reais\s*$/i, ""));
    if (amountCents !== null) return { amountCents };
  }
  if (draft.kind === "goal" && !draft.name) {
    const name = clean(/^\s*(?:nome|meta)\s*:\s*(.+)$/i.exec(text)?.[1], 60);
    if (name) return { name };
  }
  if (draft.kind !== "transaction" || draft.operation !== "create") return undefined;
  if (!draft.description) {
    const description = clean(/^\s*descri[cç][aã]o\s*:\s*(.+)$/i.exec(text)?.[1], 100);
    if (description) return { description };
  }
  const account = accountMatch(data, text.replace(/^(?:na|no|pela|pelo|conta)\s+/i, ""));
  if (account && !draft.accountId) return { accountId: account.id };
  if (account && draft.type === "transfer" && !draft.destinationAccountId) return { destinationAccountId: account.id };
  const category = draft.type !== "transfer" && suggestCategory(data, draft.type, "", text);
  if (category && !draft.category) return { category };
}

export function prepareProposal(data: FinanceData, conversationId: string, draft: AiDraft, now: Date): AiProposal {
  const target = transactionTarget(data, draft);
  const reviewedDraft = draft.kind === "transaction" && draft.operation !== "create" && target
    ? existingDraft(target, draft.operation, draft.amountCents) : draft;
  const missing = missingField(data, reviewedDraft);
  const facts = draftFacts(data, reviewedDraft);
  return {
    id: newId(), conversationId, draft: reviewedDraft, ...facts,
    status: missing ? "missing" : "pending",
    risk: draft.kind === "transaction" && draft.operation === "delete" ? 3 : 2,
    createdAt: now.toISOString(), expiresAt: new Date(+now + proposalLifetime).toISOString(),
    notice: missing ?? (facts.duplicate ? "Há um registro semelhante. Revise antes de confirmar." : undefined),
  };
}

export function proposalConflict(data: FinanceData, proposal: AiProposal) {
  return missingField(data, proposal.draft) ?? (draftFacts(data, proposal.draft).revision !== proposal.revision
    ? "Os dados mudaram. Revise a nova proposta antes de confirmar." : undefined);
}

export function executeProposal(data: FinanceData, proposal: AiProposal): { data: FinanceData; after?: string } {
  const { draft, id } = proposal;
  if (draft.kind === "budget") {
    const value = draft.amountCents!;
    return { data: { ...data, settings: { ...data.settings, monthlyBudgetCents: value } }, after: String(value) };
  }
  if (draft.kind === "goal") {
    const goal: Goal = { id: `ai:${id}`, name: draft.name!, targetCents: draft.amountCents!, savedCents: 0 };
    if (data.goals.some((item) => item.id === goal.id)) throw new Error("A meta desta proposta já existe.");
    return { data: { ...data, goals: [...data.goals, goal] }, after: snapshot(goal) };
  }
  if (draft.operation !== "create") {
    const current = transactionTarget(data, draft);
    if (!current) throw new Error("Lançamento indisponível.");
    if (draft.operation === "delete") {
      return { data: { ...data, transactions: data.transactions.filter((item) => item.id !== current.id) } };
    }
    const result = saveManualTransaction(data, { ...current, amountCents: draft.amountCents! });
    return { data: result.data, after: snapshot(result.saved) };
  }
  const transaction: Transaction = {
    id: `ai:${id}`, type: draft.type, category: draft.category!,
    description: draft.description!, date: draft.date!, status: draft.status ?? "pending",
    amountCents: draft.amountCents!, accountId: draft.accountId!,
    ...(draft.type === "transfer" ? { destinationAccountId: draft.destinationAccountId! } : {}),
  };
  if (data.transactions.some((item) => item.id === transaction.id)) throw new Error("O lançamento desta proposta já existe.");
  const result = saveManualTransaction(data, transaction);
  return { data: result.data, after: snapshot(result.saved) };
}

export function revertProposal(data: FinanceData, proposal: AiProposal): FinanceData {
  const { draft, id, before, after } = proposal;
  const conflict = () => new Error("O registro mudou depois da operação. Revise os dados antes de corrigir manualmente.");
  if (draft.kind === "budget") {
    if (String(data.settings.monthlyBudgetCents) !== after || !/^\d+$/.test(before ?? "")) throw conflict();
    return { ...data, settings: { ...data.settings, monthlyBudgetCents: Number(before) } };
  }
  const targetId = draft.kind === "transaction" && draft.transactionId ? draft.transactionId : `ai:${id}`;
  if (draft.kind === "goal") {
    const current = data.goals.find((goal) => goal.id === targetId);
    if (!current || snapshot(current) !== after || data.investments.vaults.some((vault) => vault.goalId === targetId)) throw conflict();
    return { ...data, goals: data.goals.filter((goal) => goal.id !== targetId) };
  }
  const current = data.transactions.find((entry) => entry.id === targetId);
  if (draft.operation === "delete" ? current !== undefined : !current || snapshot(current) !== after) throw conflict();
  if (draft.operation === "create") return { ...data, transactions: data.transactions.filter((entry) => entry.id !== targetId) };
  const previous: Transaction = JSON.parse(before ?? "null");
  if (previous?.id !== targetId || previous.source) throw conflict();
  return { ...data, transactions: [previous, ...data.transactions.filter((entry) => entry.id !== targetId)] };
}
