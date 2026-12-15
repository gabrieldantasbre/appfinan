import type { FinanceData, LaunchPlan, Transaction } from "../types";
import { isCategoryArchived } from "./categories.ts";
import { dueDate } from "./planning.ts";
import { editFollowing, extendSeries, settle } from "./recurring.ts";
import { installmentInvoiceDate, newId, scheduleDate, scheduledTransactions, todayISO, withCardInvoice } from "./finance.ts";

// Só oferece a antecipação para séries mensais completas que começam dois
// meses após a compra. Não infere baixas antigas nem recria parcelas excluídas.
export function invoiceAdjustment(data: FinanceData, selected: Transaction) {
  const series = selected.occurrence;
  if (series?.kind !== "installment" || !selected.cardId) return null;
  const card = data.cards.find(c => c.id === selected.cardId);
  if (!card) return null;
  const items = data.transactions.filter(t => t.occurrence?.seriesId === series.seriesId);
  const start = items.find(t => t.occurrence?.number === 1)?.date;
  if (!start || items.length !== series.count) return null;
  const dates = new Map<string, string>();
  for (const item of items) {
    const slot = item.occurrence!;
    const due = installmentInvoiceDate(start, card, slot.number);
    if (slot.kind !== "installment" || slot.count !== series.count || item.cardId !== card.id ||
      (slot.startDate && slot.startDate !== start) || item.date !== scheduleDate(start, "monthly", slot.number - 1) ||
      item.invoiceDate !== installmentInvoiceDate(start, card, slot.number + 1) ||
      (item.status === "paid" && (!item.paidOn || item.paidOn > due))) return null;
    dates.set(item.id, due);
  }
  return { dates, first: installmentInvoiceDate(start, card, 1), last: installmentInvoiceDate(start, card, series.count) };
}

export function adjustInstallmentInvoices(data: FinanceData, draft: Transaction): FinanceData {
  const selected = data.transactions.find(t => t.id === draft.id);
  const adjustment = selected && invoiceAdjustment(data, selected);
  if (!selected || !adjustment || selected.cardId !== draft.cardId || selected.date !== draft.date)
    throw new Error("As parcelas ou o cartão mudaram. Confira os vencimentos antes de ajustar a série.");
  return { ...data, transactions: data.transactions.map(t => {
    const invoiceDate = adjustment.dates.get(t.id);
    return invoiceDate ? { ...t, invoiceDate } : t;
  }) };
}

export function saveManualTransaction(data: FinanceData, transaction: Transaction, plan?: LaunchPlan, following = false, today = todayISO()) {
  if (transaction.source === "salary" || transaction.id.startsWith("salary:"))
    throw new Error("Ajuste o salário automático no perfil.");
  if (transaction.source === "investment")
    throw new Error("Edite esta movimentação na aba Investimentos.");
  if (!transaction.accountId || !data.accounts.some((account) => account.id === transaction.accountId))
    throw new Error("Escolha uma conta para este lançamento.");
  const existing = data.transactions.find((item) => item.id === transaction.id);
  if (transaction.type !== "transfer") {
    const category = data.categories.find((item) => item.id === transaction.category);
    if (!category || category.type !== transaction.type ||
      (isCategoryArchived(category, data.categories) && (plan || existing?.category !== category.id))) {
      throw new Error("Escolha uma categoria ativa para este lançamento.");
    }
  }
  if (plan && existing?.occurrence) throw new Error("Este lançamento já faz parte de uma programação.");
  const card = data.cards.find((item) => item.id === transaction.cardId);
  if (transaction.cardId && !card) throw new Error("Escolha um cartão disponível.");
  const open = plan?.kind === "fixed" && !plan.endDate;
  const entries = plan
    ? scheduledTransactions(transaction, open ? { ...plan, endDate: transaction.date } : plan, newId(), card)
    : [card ? withCardInvoice(transaction, card, existing) : transaction];
  const first = entries[0];
  const paidOn = existing?.status === "paid" && existing.date === first.date ? existing.paidOn : undefined;
  const saved = existing?.status === "pending" || (!existing && first.paymentMethod === "credit")
    ? settle(first, transaction.status, today)
    : settle({ ...first, paidOn }, transaction.status, dueDate(first));
  entries[0] = saved;
  let next: FinanceData = { ...data, transactions: [...entries, ...data.transactions.filter(item => item.id !== transaction.id)] };
  if (open && saved.occurrence) {
    const id = saved.occurrence.seriesId;
    const template = settle({ ...saved, occurrence: undefined, id: "rule:" + id }, "pending", today);
    next.rules = [...data.rules ?? [], { id, interval: plan.interval, start: saved.date, next: 1, template, paused: false }];
    next = extendSeries(next, today);
  }
  if (following && existing) next = editFollowing(next, existing, saved);
  return { saved, data: next };
}
