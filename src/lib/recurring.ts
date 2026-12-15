import type { FinanceData, SeriesRule, Transaction } from "../types";
import { dateInMonth, shiftMonth } from "./dates.ts";
import { isFuturePendingOccurrence, scheduleDate, syncSalary, withCardInvoice } from "./finance.ts";
import { dueDate } from "./planning.ts";

export function settle(t: Transaction, status: Transaction["status"], today: string): Transaction {
  const { paidOn, ...base } = t;
  if (status === "pending") return { ...base, status };
  const date = paidOn ?? today;
  return { ...base, status, ...(date < dueDate(t) ? { paidOn: date } : {}) };
}

// O cursor avança mesmo quando uma ocorrência pontual é excluída.
export function extendSeries(data: FinanceData, today: string) {
  if (!data.rules?.length) return data;
  const added: Transaction[] = [];
  const horizon = dateInMonth(shiftMonth(today.slice(0, 7), 14), 31);
  const rules = data.rules.map(rule => {
    if (rule.paused) return rule;
    const { start, interval, template } = rule;
    const card = data.cards.find(c => c.id === template.cardId);
    let next = rule.next;
    const batch: Transaction[] = [];
    const contractStart = data.transactions.find(t => t.occurrence?.seriesId === rule.id)?.occurrence?.contractStart ?? start;
    while (next < 11000) {
      const date = scheduleDate(start, interval, next);
      if (date > horizon || date > "2100-12-31") break;
      next++;
      const entry: Transaction = { ...template, date, id: rule.id + ":" + next, status: "pending",
        occurrence: { kind: "fixed", contractStart, frequency:interval, seriesId: rule.id, number: next, count: next } };
      batch.push(card ? withCardInvoice(entry, card) : entry);
      if (data.transactions.length + added.length + batch.length > 50000) throw new Error("Limite de lançamentos atingido.");
    }
    if (!batch.length) return rule;
    for (const t of batch) {
      if (t.occurrence) t.occurrence.count = next;
      added.push(t);
    }
    return { ...rule, next };
  });
  return added.length ? { ...data, rules, transactions: [...data.transactions, ...added] } : data;
}

export function syncFinance(data: FinanceData, today: string) {
  return extendSeries(syncSalary(data, today), today);
}

export function changeSeries(data: FinanceData, id: string, action: "pause" | "resume" | "cancel", today: string): FinanceData {
  const matches = (t: Transaction) => t.occurrence?.kind === "fixed" && t.occurrence.seriesId === id;
  const pending = (t: Transaction) => matches(t) && t.status === "pending" && t.date >= today;
  const paused = data.paused ?? [];
  const transactions = action === "resume" ? [...data.transactions, ...paused.filter(pending)] : data.transactions.filter(t => !pending(t));
  const rules = data.rules?.flatMap((r): SeriesRule[] => {
    if (r.id !== id) return [r];
    if (action === "cancel") return [];
    let next = r.next;
    if (action === "resume") while (next < 11000 && scheduleDate(r.start, r.interval, next) < today) next++;
    return [{ ...r, next, paused: action === "pause" }];
  });
  return { ...data, transactions, rules, paused: action === "pause"
    ? [...paused, ...data.transactions.filter(pending)] : paused.filter(t => !matches(t)) };
}

export function editFollowing(data: FinanceData, selected: Transaction, edited: Transaction): FinanceData {
  if (selected.occurrence?.kind !== "fixed" || selected.status !== "pending") throw new Error("Selecione uma pendência fixa.");
  if (selected.date !== edited.date) throw new Error("Para alterar a data, edite apenas esta ocorrência.");
  const card = data.cards.find(c => c.id === edited.cardId);
  function apply(t: Transaction): Transaction {
    const base = settle({ ...edited, date: t.date, id: t.id, occurrence: t.occurrence }, "pending", t.date);
    return card ? withCardInvoice(base, card, t) : base;
  }
  const update = (t: Transaction) => t.id !== selected.id && isFuturePendingOccurrence(t, selected) ? apply(t) : t;
  return { ...data, transactions: data.transactions.map(update), paused: data.paused?.map(update),
    rules: data.rules?.map(r => r.id === selected.occurrence?.seriesId ? { ...r, template: apply(r.template) } : r) };
}
