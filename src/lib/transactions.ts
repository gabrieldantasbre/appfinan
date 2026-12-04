import type { FinanceData, LaunchPlan, Transaction } from "../types";
import { isCategoryArchived } from "./categories.ts";
import { newId, scheduledTransactions, withCardInvoice } from "./finance.ts";

export function saveManualTransaction(data: FinanceData, transaction: Transaction, plan?: LaunchPlan) {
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
  const entries = plan
    ? scheduledTransactions(transaction, plan, newId(), card)
    : [card ? withCardInvoice(transaction, card, existing) : transaction];
  return {
    saved: entries[0],
    data: { ...data, transactions: [...entries, ...data.transactions.filter((item) => item.id !== transaction.id)] },
  };
}
