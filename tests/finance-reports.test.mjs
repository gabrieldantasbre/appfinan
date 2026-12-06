import assert from "node:assert/strict";
import { test } from "node:test";
import { demoData, decodeData } from "../src/lib/finance.ts";
import { answerReport, categoryReport, emptyReportFilters, reportGrants } from "../src/lib/finance-reports.ts";
import { analysisShortcuts } from "../src/lib/finan-ai/analysis-shortcuts.ts";
import { applyFinanAICommand } from "../src/lib/finan-ai/orchestrator.ts";

const today = "2026-12-12";
const month = "2026-12";
const permissions = { mode: "read", grants: reportGrants };
const entry = (id, date, amountCents, options = {}) => ({
  id, date, amountCents, description: id, type: "expense", category: "food", status: "paid", accountId: "demo-inter", ...options,
});
function fixture() {
  const data = demoData(new Date(2026, 11, 12));
  data.settings.monthlyBudgetCents = 30000;
  data.cards = [{ id: "card", name: "Cartão Inter", icon: "card-outline", limitCents: 50000, closingDay: 20, dueDay: 5, paymentAccountId: "demo-inter" }];
  data.transactions = [
    entry("Compromisso", "2026-12-04", 5000, { occurrence: { seriesId: "fixo", kind: "fixed", number: 1, count: 2 } }),
    entry("Refeição", "2026-12-11", 8000, { category: "dining", accountId: "demo-nubank" }),
    entry("Compra no cartão", "2026-11-20", 7000, { paymentMethod: "credit", cardId: "card", invoiceDate: "2026-12-05", status: "pending" }),
    entry("Parcela futura", "2026-12-28", 3000, { paymentMethod: "credit", cardId: "card", invoiceDate: "2027-02-05", status: "pending" }),
    entry("Receita", "2026-12-01", 50000, { type: "income", category: "salary" }),
    entry("Transferência", "2026-12-02", 60000, { type: "transfer", category: "transfer", destinationAccountId: "demo-nubank" }),
    entry("Anterior", "2026-11-08", 6500),
    entry("Ano anterior", "2025-12-07", 9000),
    entry("Ano anterior após corte", "2025-12-20", 20000),
  ];
  return data;
}

test("o relatório de categorias combina origem, categoria, situação e base de data sem duplicar transferências", () => {
  const data = fixture();
  const paid = categoryReport(data, month, today, "entry", { ...emptyReportFilters, status: ["paid"] });
  assert.deepEqual(paid.expenses.map(({ id, total }) => [id, total]), [["dining", 8000], ["food", 5000]]);
  assert.deepEqual(paid.income.map(({ total }) => total), [50000]);
  const only = { ...emptyReportFilters, cards: ["card"], categories: ["food"], status: ["pending"] };
  assert.equal(categoryReport(data, month, today, "entry", only).expenses[0].total, 3000);
  assert.equal(categoryReport(data, month, today, "invoice", only).expenses[0].total, 7000);
  const combined = { ...emptyReportFilters, accounts: ["demo-inter"], cards: ["card"] };
  assert.deepEqual(categoryReport(data, month, today, "invoice", combined).expenses.map(({ total }) => total), [12000]);
});

test("o Modo IA distingue realizados, fixos, faturas e a comparação dos mesmos dias", () => {
  const data = fixture();
  const before = structuredClone(data);
  const report = (request) => answerReport(data, permissions, request, month, today);
  const monthly = report({ preset: "monthly" });
  assert.match(monthly.text, /aumentaram/);
  assert.equal(monthly.rows.find((row) => row.label === "Variação das despesas pagas").cents, 6500);
  assert.equal(report({ preset: "fixed" }).rows[0].cents, 5000);
  assert.deepEqual(report({ preset: "invoices" }).chart.bars.map(({ cents }) => cents), [7000, 0, 3000, 0]);
  assert.equal(report({ question: "O que mais pesou na última fatura?" }).rows[0].cents, 7000);
  assert.equal(report({ question: "Onde estou gastando mais?" }).chart.bars[0].cents, 12000);
  const annual = report({ question: "2025 x 2026" });
  assert.equal(annual.title, "2025 × 2026");
  assert.equal(annual.rows.find((row) => row.label === "Despesas de 2025").cents, 9000);
  assert.equal(annual.rows.find((row) => row.label === "Despesas de 2026").cents, 19500);
  assert.deepEqual(data, before);
});

test("consultas respeitam os escopos e atalhos do chat reaproveitam o pedido sem confirmar propostas", () => {
  const data = fixture();
  const request = { question: "Onde estou gastando mais?" };
  const denied = answerReport(data, { mode: "read", grants: ["reports"] }, request, month, today);
  assert.equal(denied.missingAccess, true);
  assert.equal(denied.chart, undefined);
  assert.equal(answerReport(data, permissions, { question: "Registre uma despesa de R$ 1000" }, month, today).rows, undefined);
  const now = new Date("2026-12-12T15:00:00.000Z");
  const send = (state, text) => applyFinanAICommand(state, { type: "send", text, month }, now, today);
  const response = send(data, "Analise meus gastos e me diga meu saldo");
  const choices = response.finanAI.conversations[0].messages.at(-1).choices;
  assert.deepEqual(choices.map(({ text }) => text), ["Analise meus gastos", "meu saldo"]);
  const restored = decodeData(response, true);
  const blocked = send(restored, choices[1].text).finanAI.conversations[0].messages.at(-1);
  assert.equal(blocked.permission, "balance");
  assert.equal(blocked.card, undefined);
  const granted = applyFinanAICommand(restored, { type: "permissions", mode: "read", grants: ["balance"] }, now, today);
  const next = send(granted, choices[1].text);
  assert.ok(next.finanAI.conversations[0].messages.at(-1).card.rows.length);
  assert.deepEqual(next.transactions, data.transactions);
});

test("chat e relatórios compartilham números, períodos e permissão de lançamentos nas novas análises", () => {
  const data = fixture();
  data.settings.monthlySalaryCents = 10000;
  data.settings.salaryStartMonth = "2027-01";
  data.transactions.push(
    entry("Conta atrasada", "2026-12-09", 2000, { status: "pending" }),
    entry("Conta que vence hoje", today, 4000, { status: "pending" }),
    entry("Gasto pago após o corte", "2026-12-15", 1000),
    entry("Gasto do mês anterior após o corte", "2026-11-20", 15000),
    entry("Conta anterior", "2026-11-11", 9000, { status: "pending" }),
  );
  const now = new Date("2026-12-12T15:00:00.000Z");
  const chatData = applyFinanAICommand(data, { type: "permissions", mode: "read", grants: ["transactions"] }, now, today);
  for (const { id, question } of analysisShortcuts) {
    const report = answerReport(data, permissions, { preset: id }, month, today);
    const asked = answerReport(data, permissions, { question }, month, today);
    assert.deepEqual(asked, report);
    assert.equal(answerReport(data, { mode: "read", grants: ["reports"] }, { preset: id }, month, today).missingAccess, true);
    const response = applyFinanAICommand(chatData, { type: "send", text: question, month }, now, today);
    const last = response.finanAI.conversations[0].messages.at(-1);
    assert.equal(last.permission, "transactions");
    assert.deepEqual(last.card.rows, report.rows);
    assert.deepEqual(response.transactions, data.transactions);
  }
  const changes = answerReport(data, permissions, { preset: "spending_changes" }, month, today);
  assert.deepEqual(changes.chart.bars.map(({ cents, tone }) => [cents, tone]), [[8000, "red"], [-1500, "green"]]);
  const relative = answerReport(data, permissions, { question: "Compare gastos por categoria com o mês passado" }, month, today);
  assert.deepEqual(relative, changes);
  const overdue = answerReport(data, permissions, { preset: "overdue_expenses" }, month, today);
  assert.equal(overdue.rows[0].cents, 2000);
  assert.equal(overdue.rows.length, 2);
  const previous = answerReport(data, permissions, { question: "Quais contas estão vencidas em 2026-11?" }, month, today);
  assert.equal(previous.rows[0].cents, 9000);
  const projection = answerReport(data, permissions, { preset: "cash_flow_projection" }, month, today);
  assert.deepEqual(projection.chart.bars.map(({ cents }) => cents), [23000, 10000, 7000]);
  data.settings.monthlySalaryCents = 0;
  const sparse = answerReport(data, permissions, { preset: "cash_flow_projection" }, month, today);
  assert.ok(sparse.rows.some(({ label, value }) => label === "janeiro de 2027" && value === "Sem lançamentos"));
  assert.deepEqual(sparse.chart.bars.map(({ cents }) => cents), [23000, -3000]);
});
