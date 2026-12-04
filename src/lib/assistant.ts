import type { Transaction } from "../types";
import type { Category } from "./categories.ts";
import { categoryTotals, summarize } from "./finance.ts";

export function assistantMonth(items: Transaction[], categories: Category[], budgetCents: number) {
  const totals = summarize(items);
  const incomeCents = totals.income + totals.pendingIncome;
  const expenseCents = totals.expense + totals.pendingExpense;

  let priority: "start" | "income" | "deficit" | "budget" | "pending" | "review";
  if (incomeCents === 0 && expenseCents === 0) priority = "start";
  else if (incomeCents === 0) priority = "income";
  else if (totals.projected < 0) priority = "deficit";
  else if (budgetCents > 0 && expenseCents >= budgetCents) priority = "budget";
  else if (totals.pendingExpense > 0) priority = "pending";
  else priority = "review";

  return {
    priority,
    incomeCents,
    expenseCents,
    projectedCents: totals.projected,
    largestExpense: categoryTotals(items, categories)[0],
  };
}
