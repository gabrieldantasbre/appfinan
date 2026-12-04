import type { FinanceData, Transaction } from "../types";
import { isStockOperation, operationLabels } from "./investments.ts";

export const activityAreas = {
  transactions: "Lançamentos",
  accounts: "Contas",
  cards: "Cartões",
  agenda: "Agenda",
  categories: "Categorias",
  goals: "Metas",
  investments: "Investimentos",
  settings: "Ajustes",
  backups: "Backups",
} as const;

export type ActivityArea = keyof typeof activityAreas;
export type ActivityEvent = { area: ActivityArea; title: string; detail?: string };
export type ActivityRecord = ActivityEvent & { id: string; at: string };

export function isActivityArea(value: unknown): value is ActivityArea {
  return typeof value === "string" && Object.hasOwn(activityAreas, value);
}

function sameRecord<T extends object>(before: T, after: T) {
  if (before === after) return true;
  return (Object.keys({ ...before, ...after }) as (keyof T)[]).every((key) => {
    const value = before[key];
    const next = after[key];
    return value === next || (value !== null && next !== null && typeof value === "object" &&
      typeof next === "object" && JSON.stringify(value) === JSON.stringify(next));
  });
}

function trackChanges<T extends object>(before: readonly T[], after: readonly T[], key: (item: T) => string,
  emit: (old: T | undefined, next: T | undefined) => void) {
  if (before === after) return;
  const previous = new Map(before.map((item) => [key(item), item]));
  for (const item of after) {
    const id = key(item);
    const old = previous.get(id);
    if (!old || !sameRecord(old, item)) emit(old, item);
    previous.delete(id);
  }
  for (const old of previous.values()) emit(old, undefined);
}

const byId = (item: { id: string }) => item.id;
const transactionNames = { income: "Receita", expense: "Despesa", transfer: "Transferência" } as const;

function transactionEvent(item: Transaction, before: Transaction | undefined, after: Transaction | undefined): ActivityEvent {
  const salary = item.source === "salary";
  const detail = salary ? `${item.description} · ${item.date.slice(5, 7)}/${item.date.slice(0, 4)}` : item.description;
  let title: string;
  if (!after) title = salary ? "Salário automático removido" : "Lançamento excluído";
  else if (!before) title = salary ? "Salário automático registrado" : `${transactionNames[item.type]} registrada`;
  else if (before.status !== after.status) title = after.status === "pending" ? "Lançamento marcado como pendente" :
    salary ? "Salário automático recebido" : item.type === "income" ? "Receita marcada como recebida" :
      item.type === "transfer" ? "Transferência confirmada" : "Despesa marcada como paga";
  else title = salary ? "Salário automático atualizado" : "Lançamento editado";
  return { area: "transactions", title, detail };
}

export function activityForChanges(before: FinanceData, after: FinanceData): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  const scheduled = new Map<string, { description: string; count: number }>();
  trackChanges(before.transactions, after.transactions, byId, (old, next) => {
    const item = next ?? old!;
    if (next?.occurrence && !old?.occurrence) {
      scheduled.set(next.occurrence.seriesId, { description: next.description, count: next.occurrence.count });
    } else {
      events.push(transactionEvent(item, old, next));
    }
  });
  for (const series of scheduled.values()) events.push({ area: "transactions", title: "Série programada",
    detail: `${series.description} · ${series.count} ${series.count === 1 ? "lançamento" : "lançamentos"}` });

  function trackNamed<T extends { id: string; name: string }>(old: readonly T[], next: readonly T[],
    area: ActivityArea, name: string, titles: readonly [string, string, string]) {
    trackChanges(old, next, byId, (a, b) => events.push({ area, title: `${name} ${!a ? titles[0] : b ? titles[1] : titles[2]}`,
      detail: b?.name ?? a?.name }));
  }
  trackNamed(before.accounts, after.accounts, "accounts", "Conta", ["criada", "editada", "excluída"]);
  trackNamed(before.cards, after.cards, "cards", "Cartão", ["criado", "editado", "excluído"]);
  trackNamed(before.goals, after.goals, "goals", "Meta", ["criada", "editada", "excluída"]);
  trackNamed(before.investments.vaults, after.investments.vaults, "investments", "Cofre", ["criado", "editado", "excluído"]);
  trackChanges(before.appointments, after.appointments, byId, (old, next) => {
    const title = !next ? "Compromisso excluído" : !old ? "Compromisso criado" :
      next.completedDates.length > old.completedDates.length ? "Compromisso concluído" :
        next.completedDates.length < old.completedDates.length && old.date === next.date && old.repeat === next.repeat
          ? "Compromisso reaberto" : "Compromisso editado";
    events.push({ area: "agenda", title, detail: next?.title ?? old?.title });
  });

  trackChanges(before.categories, after.categories, byId, (old, next) => {
    const item = next ?? old!;
    const entity = item.parentId ? "Subcategoria" : "Categoria";
    const action = !old ? "criada" : !next ? "excluída" : !old.archived && next.archived ? "arquivada" :
      old.archived && !next.archived ? "restaurada" : "editada";
    events.push({ area: "categories", title: `${entity} ${action}`, detail: item.label });
  });

  const vaults = new Map([...before.investments.vaults, ...after.investments.vaults].map((item) => [item.id, item.name]));
  trackChanges(before.investments.operations, after.investments.operations, byId, (old, next) => {
    const item = next ?? old!;
    const title = !next ? "Operação de investimento excluída" : old ? "Operação de investimento editada" :
      item.type === "buy" ? "Compra de ações registrada" : item.type === "sell" ? "Venda de ações registrada" :
        item.type === "deposit" ? "Depósito no cofre registrado" : "Retirada do cofre registrada";
    const target = isStockOperation(item) ? item.ticker : vaults.get(item.vaultId);
    events.push({ area: "investments", title, detail: old && next ? `${operationLabels[item.type]} · ${target}` : target });
  });
  trackChanges(before.investments.quotes, after.investments.quotes, (item) => item.ticker, (old, next) => {
    events.push({ area: "investments", title: next ? "Cotação atualizada" : "Cotação removida", detail: next?.ticker ?? old?.ticker });
  });

  const a = before.settings;
  const b = after.settings;
  const settingsChanges = [
    a.name !== b.name && "Nome do perfil",
    a.monthlyBudgetCents !== b.monthlyBudgetCents && "Limite mensal",
    a.hideAmounts !== b.hideAmounts && "Visibilidade dos valores",
    a.theme !== b.theme && "Tema",
    (a.monthlySalaryCents !== b.monthlySalaryCents || a.salaryDay !== b.salaryDay || a.salaryAccountId !== b.salaryAccountId ||
      a.salaryStartMonth !== b.salaryStartMonth) && "Salário automático",
  ].filter(Boolean);
  if (settingsChanges.length) {
    const title = settingsChanges.length === 1 && a.hideAmounts !== b.hideAmounts
      ? b.hideAmounts ? "Valores ocultados" : "Valores exibidos"
      : "Preferências atualizadas";
    events.push({ area: "settings", title, detail: settingsChanges.join(" · ") });
  }
  return events;
}
