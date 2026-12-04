import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyData } from "../src/lib/finance.ts";
import { READ_TOOLS, runInvestmentSimulation, runReadTool } from "../src/lib/finan-ai/read.ts";

const today = "2026-11-13";
const fixtureTransaction = (id, type, date, amountCents, fields = {}) => ({
  id, type, date, amountCents, description: id, status: "paid", category: type === "income" ? "salary" : "food", ...fields,
});
const run = (data, tool, input) => runReadTool({ kind: "read", tool, ...input }, { data, today, month: "2026-11" });

test("saldo usa contas autorizadas, saldos iniciais e lançamentos realizados", () => {
  const data = emptyData();
  data.accounts = [
    { id: "visible", name: "Principal Nubank", bankId: "nubank", icon: "bank", includeInTotal: true, openingBalanceCents: 12000 },
    { id: "excluded", name: "Reserva Nubank", bankId: "nubank", icon: "bank", includeInTotal: false, openingBalanceCents: 8000 },
  ];
  data.transactions = [
    fixtureTransaction("mercado", "expense", "2026-11-12", 2000, { accountId: "visible" }),
    fixtureTransaction("salário futuro", "income", "2026-11-15", 9000, { accountId: "visible" }),
    fixtureTransaction("pendente", "expense", "2026-11-09", 100, { accountId: "visible", status: "pending" }),
  ];
  assert.equal(READ_TOOLS.get_balance.permission, "balance");
  assert.equal(READ_TOOLS.get_accounts.permission, "accounts");
  assert.equal(run(data, "get_balance").rows[0].cents, 10000);
  assert.equal(run(data, "get_balance", { query: "Reserva Nubank" }).rows[0].cents, 8000);
  assert.equal(run(data, "get_balance", { query: "Nubank" }).rows.length, 2);
  assert.ok(run(data, "get_balance", { query: "Nubank" }).rows.every((row) => row.cents === undefined));
  assert.ok(run(data, "get_accounts").rows.every((row) => row.cents === undefined));
});

test("faturas somam apenas compras pendentes e próximas contas não repetem o cartão", () => {
  const data = emptyData();
  data.cards = [{ id: "card", name: "Cartão teste", limitCents: 100000, closingDay: 1, dueDay: 3 }];
  const credit = { paymentMethod: "credit", cardId: "card", invoiceDate: "2026-12-03" };
  data.transactions = [
    fixtureTransaction("pendente", "expense", "2026-11-12", 5000, { ...credit, status: "pending" }),
    fixtureTransaction("pago", "expense", "2026-11-10", 4000, credit),
    fixtureTransaction("vencida", "expense", "2026-10-15", 6000, { ...credit, invoiceDate: "2026-11-03", status: "pending" }),
    fixtureTransaction("locação", "expense", "2026-11-14", 11000, { status: "pending" }),
  ];
  assert.equal(run(data, "get_invoices", { query: "next" }).rows[0].cents, 5000);
  assert.equal(run(data, "get_invoices").rows[0].cents, 6000);
  assert.deepEqual(run(data, "get_upcoming").rows.map((row) => row.cents), [11000]);
  assert.deepEqual(run(data, "analyze_expenses", { month: "2026-12" }).rows.slice(0, 2).map((row) => row.cents), [4000, 5000]);
});

test("comparação usa dias equivalentes e relatórios separam previsão de saldo", () => {
  const data = emptyData();
  data.settings.monthlyBudgetCents = 30000;
  data.transactions = [
    fixtureTransaction("Outubro cedo", "expense", "2026-10-13", 3000),
    fixtureTransaction("Outubro tarde", "expense", "2026-10-14", 29000),
    fixtureTransaction("Novembro cedo", "expense", "2026-11-12", 5000),
    fixtureTransaction("Novembro tarde", "expense", "2026-11-18", 14000, { status: "pending" }),
    fixtureTransaction("Receita", "income", "2026-11-11", 15200),
    fixtureTransaction("Transferência", "transfer", "2026-11-11", 90000),
  ];
  const comparison = run(data, "compare_periods");
  assert.deepEqual(comparison.rows.map((row) => row.cents), [0, 15200, 3000, 5000, 2000]);
  const forecast = run(data, "forecast_balance");
  assert.equal(forecast.rows.find((row) => row.label === "Resultado mensal previsto").cents, -3800);
  assert.equal(run(data, "get_budgets").rows[2].cents, 11000);
  assert.ok(run(data, "generate_report").rows.some((row) => row.label === "Taxa de economia realizada"));
  data.settings.hideAmounts = true;
  assert.ok(run(data, "generate_report").rows.every((row) => row.value === undefined));
  assert.ok(!forecast.text.includes("R$"));
});

test("compra em parcelas usa centavos e separa dado ausente de cenário negativo", () => {
  const data = emptyData();
  const input = { amountCents: 10001, installments: 3 };
  assert.equal(READ_TOOLS.simulate_purchase.permission, "transactions");
  assert.equal(READ_TOOLS.generate_report.permission, "reports");
  assert.deepEqual(run(data, "simulate_purchase", input).rows.map((row) => row.cents), [10001, undefined, 3334]);
  data.transactions = [
    fixtureTransaction("Receita", "income", "2026-11-10", 10000),
    fixtureTransaction("Despesa", "expense", "2026-11-21", 7500, { status: "pending" }),
  ];
  assert.deepEqual(run(data, "simulate_purchase", input).rows.slice(-2).map((row) => row.cents), [2500, -834]);
  assert.equal(data.transactions.length, 2);
});

test("investimento usa apenas premissas informadas, arredonda no fim e limita o resultado", () => {
  const intent = { kind: "simulation", tool: "simulate_investment", principalCents: 100000, rateBps: 100, interval: "month", periods: 12, simple: false };
  assert.deepEqual(runInvestmentSimulation(intent).rows.map((row) => row.cents), [100000, 12683, 112683]);
  assert.deepEqual(runInvestmentSimulation({ ...intent, simple: true }).rows.map((row) => row.cents), [100000, 12000, 112000]);
  assert.deepEqual(runInvestmentSimulation({ ...intent, principalCents: 1, rateBps: 5000, periods: 1 }).rows.map((row) => row.cents), [1, 1, 2]);
  assert.equal(runInvestmentSimulation({ ...intent, rateBps: 10000, periods: 240 }).rows, undefined);
  assert.equal(runInvestmentSimulation({ ...intent, periods: -1 }).rows, undefined);
});
