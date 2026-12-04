import assert from "node:assert/strict";
import { test } from "node:test";
import { assistantMonth } from "../src/lib/assistant.ts";
import { emptyData, transactionsForMonth } from "../src/lib/finance.ts";

test("o assistente respeita o mês da fatura, inclui pendências e ignora transferências", () => {
  const data = emptyData();
  data.transactions = [
    { id: "1", type: "income", amountCents: 120000, date: "2026-11-05", status: "paid" },
    { id: "2", type: "income", amountCents: 10000, date: "2026-11-28", status: "pending" },
    { id: "3", type: "expense", category: "food", amountCents: 30000, date: "2026-11-10", status: "paid" },
    { id: "4", type: "expense", category: "food", amountCents: 10000, date: "2026-10-27", status: "pending",
      paymentMethod: "credit", invoiceDate: "2026-11-08" },
    { id: "5", type: "transfer", amountCents: 99999, date: "2026-11-12", status: "paid" },
  ];
  const items = transactionsForMonth(data, "2026-11", "2026-11-12");
  const result = assistantMonth(items, data.categories, 40000);

  assert.equal(result.incomeCents, 130000);
  assert.equal(result.expenseCents, 40000);
  assert.equal(result.projectedCents, 90000);
  assert.equal(result.largestExpense?.total, 40000);
  assert.equal(result.priority, "budget");
  assert.equal(assistantMonth(items, data.categories, 50000).priority, "pending");
});

test("o assistente distingue mês vazio, cadastro de receitas e déficit", () => {
  const { categories } = emptyData();
  const expense = { type: "expense", category: "food", amountCents: 30000, status: "pending" };
  const income = { type: "income", amountCents: 20000, status: "paid" };

  assert.equal(assistantMonth([], categories, 10000).priority, "start");
  assert.equal(assistantMonth([expense], categories, 10000).priority, "income");
  assert.equal(assistantMonth([expense, income], categories, 10000).priority, "deficit");
});
