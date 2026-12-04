import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creditDebt,
  dateInMonth,
  decodeData,
  emptyData,
  monthlyTransactions,
  nextMonthExpenseForecast,
  parseBackup,
  serializeBackup,
  summarize,
  syncSalary,
  transactionMonth,
  transactionsForMonth,
  updateFinanceSettings,
} from "../src/lib/finance.ts";
import { FinanceSession } from "../src/lib/session.ts";

const withSalary = (day = 5, today = "2026-11-01") => updateFinanceSettings(
  emptyData(), { monthlySalaryCents: 350000, salaryDay: day }, today,
);

const purchase = (changes = {}) => ({
  id: "purchase-1",
  description: "Supermercado no cartão",
  type: "expense",
  category: "food",
  amountCents: 12345,
  date: "2026-11-27",
  status: "pending",
  paymentMethod: "credit",
  ...changes,
});

test("previsão do próximo mês soma despesas pagas e pendentes no mês da fatura ou da despesa", () => {
  const items = [
    purchase({ date: "2026-12-27", invoiceDate: "2027-01-08", amountCents: 12500 }),
    purchase({ date: "2026-12-29", amountCents: 3000 }),
    purchase({ date: "2027-01-03", paymentMethod: undefined, amountCents: 20000,
      occurrence: { seriesId: "aluguel", kind: "fixed", number: 2, count: 12 } }),
    purchase({ date: "2027-01-04", paymentMethod: undefined, amountCents: 4500, status: "paid" }),
    purchase({ date: "2027-01-10", invoiceDate: "2027-02-08", amountCents: 99000 }),
    purchase({ date: "2026-12-31", paymentMethod: undefined, amountCents: 66000 }),
    purchase({ date: "2027-01-05", paymentMethod: undefined, type: "income", amountCents: 53000 }),
    purchase({ date: "2027-01-05", paymentMethod: undefined, type: "transfer", amountCents: 74000 }),
  ];
  assert.deepEqual(nextMonthExpenseForecast(items, "2026-12"), {
    nextMonth: "2027-01", paidCents: 4500, pendingCents: 35500, totalCents: 40000,
  });
  assert.equal(creditDebt(items, "2026-12").nextCents, 15500);
});

test("salário fica previsto antes do dia e recebido na data, sem duplicação", () => {
  const initial = withSalary();
  assert.equal(initial.transactions.length, 1);
  assert.equal(initial.transactions[0].date, "2026-11-05");
  assert.equal(initial.transactions[0].status, "pending");
  assert.equal(summarize(initial.transactions).balance, 0);
  assert.equal(summarize(initial.transactions).projected, 350000);
  const received = syncSalary(initial, "2026-11-05");
  assert.equal(received.transactions.length, 1);
  assert.equal(received.transactions[0].status, "paid");
  assert.equal(summarize(received.transactions).balance, 350000);
  assert.equal(syncSalary(received, "2026-11-27"), received);
  assert.equal(monthlyTransactions(received.transactions, "2026-10").length, 0);
});

test("salário usa o último dia em meses curtos e respeita ano bissexto", () => {
  assert.equal(dateInMonth("2026-02", 31), "2026-02-28");
  assert.equal(dateInMonth("2028-02", 31), "2028-02-29");
  const initial = withSalary(31, "2026-02-01");
  assert.equal(syncSalary(initial, "2026-02-27").transactions[0].status, "pending");
  assert.equal(syncSalary(initial, "2026-02-28").transactions[0].status, "paid");
});

test("reabrir o app recupera meses não visitados e os meses futuros são apenas previstos", () => {
  const initial = withSalary(31);
  const future = transactionsForMonth(initial, "2027-02", "2026-11-01");
  assert.equal(future[0].date, "2027-02-28");
  assert.equal(future[0].status, "pending");
  assert.equal(initial.transactions.length, 1);
  const reopened = syncSalary(initial, "2027-02-10");
  assert.equal(reopened.transactions.length, 4);
  assert.equal(summarize(reopened.transactions).income, 1050000);
  assert.equal(summarize(reopened.transactions).pendingIncome, 350000);
  assert.equal(syncSalary(reopened, "2027-02-10"), reopened);
});

test("ajustar salário corrige o mês atual e preserva os meses anteriores", () => {
  const initial = withSalary(30);
  const edited = updateFinanceSettings(initial,
    { monthlySalaryCents: 400000, salaryDay: 28 }, "2026-11-20");
  assert.equal(edited.transactions[0].amountCents, 400000);
  assert.equal(edited.transactions[0].date, "2026-11-28");
  const received = syncSalary(edited, "2026-12-01");
  const raised = updateFinanceSettings(received,
    { monthlySalaryCents: 450000, salaryDay: 5 }, "2026-12-02");
  assert.equal(monthlyTransactions(raised.transactions, "2026-11")[0].amountCents, 400000);
  assert.equal(monthlyTransactions(raised.transactions, "2026-12")[0].amountCents, 450000);
  assert.equal(monthlyTransactions(raised.transactions, "2026-12")[0].date, "2026-12-05");
  const paid = syncSalary(raised, "2026-12-06");
  const changedAfterPay = updateFinanceSettings(paid,
    { monthlySalaryCents: 500000, salaryDay: 10 }, "2026-12-07");
  assert.equal(monthlyTransactions(changedAfterPay.transactions, "2026-12")[0].amountCents, 500000);
  assert.equal(monthlyTransactions(changedAfterPay.transactions, "2026-12")[0].date, "2026-12-10");
  assert.equal(monthlyTransactions(changedAfterPay.transactions, "2026-12")[0].status, "pending");
  assert.deepEqual(monthlyTransactions(changedAfterPay.transactions, "2026-11"), monthlyTransactions(paid.transactions, "2026-11"));
  assert.equal(transactionsForMonth(changedAfterPay, "2027-01", "2026-12-07")[0].amountCents, 500000);
});

test("desativar remove salário pendente e reativar não preenche meses desativados", () => {
  const disabled = updateFinanceSettings(withSalary(30),
    { monthlySalaryCents: 0 }, "2026-11-10");
  assert.equal(disabled.transactions.length, 0);
  assert.equal(disabled.settings.salaryStartMonth, null);
  assert.equal(transactionsForMonth(disabled, "2026-12", "2026-11-10").length, 0);
  const reenabled = updateFinanceSettings(disabled,
    { monthlySalaryCents: 400000 }, "2027-01-01");
  assert.equal(reenabled.transactions.length, 1);
  assert.equal(reenabled.transactions[0].date, "2027-01-30");
  const paid = withSalary(5, "2026-11-27");
  const stopped = updateFinanceSettings(paid, { monthlySalaryCents: 0 }, "2026-11-27");
  assert.deepEqual(stopped.transactions, paid.transactions);
});

test("compra no cartão afeta só o mês seguinte e preserva a data da compra", () => {
  const item = purchase();
  assert.equal(transactionMonth(item), "2026-12");
  assert.equal(monthlyTransactions([item], "2026-11").length, 0);
  const invoice = monthlyTransactions([item], "2026-12");
  assert.equal(invoice[0].date, "2026-11-27");
  assert.equal(summarize(invoice).balance, 0);
  assert.equal(summarize(invoice).pendingExpense, 12345);
  assert.equal(summarize(invoice).projected, -12345);
  assert.equal(transactionMonth(purchase({ date: "2026-12-31" })), "2027-01");
  assert.equal(transactionMonth(purchase({ paymentMethod: undefined })), "2026-11");
});

test("dívidas separam próxima fatura, mês atual e anteriores, excluindo pagamentos", () => {
  const items = [
    purchase(),
    purchase({ id: "purchase-2", date: "2026-10-10", amountCents: 5000 }),
    purchase({ id: "purchase-3", date: "2026-09-30", amountCents: 2000 }),
    purchase({ id: "purchase-4", status: "paid", amountCents: 7000 }),
    purchase({ id: "cash", paymentMethod: undefined, amountCents: 50000 }),
  ];
  const debt = creditDebt(items, "2026-11");
  assert.equal(debt.nextCents, 12345);
  assert.equal(debt.currentCents, 5000);
  assert.equal(debt.overdueCents, 2000);
  assert.equal(debt.overdueMonth, "2026-10");
  assert.deepEqual(debt.nextItems, [items[0]]);
  assert.equal(creditDebt(items, "2026-12").currentCents, 12345);
  const paid = items.map((item) => item.id === "purchase-1" ? { ...item, status: "paid" } : item);
  assert.equal(creditDebt(paid, "2026-11").nextCents, 0);
  assert.equal(summarize(monthlyTransactions(paid, "2026-12")).expense, 19345);
});

test("editar data, valor e forma de pagamento ou excluir recalcula a dívida", () => {
  assert.equal(creditDebt([purchase({ amountCents: 5000 })], "2026-11").nextCents, 5000);
  assert.equal(creditDebt([purchase({ date: "2026-12-01" })], "2026-11").nextCents, 0);
  assert.equal(creditDebt([purchase({ date: "2026-12-01" })], "2026-12").nextCents, 12345);
  assert.equal(creditDebt([purchase({ paymentMethod: undefined })], "2026-11").nextCents, 0);
  assert.equal(creditDebt([], "2026-11").nextCents, 0);
});

test("backups antigos migram sem alterar movimentos e novos preservam salário e cartão", () => {
  const legacy = { ...emptyData(), settings: { name: "Ana", monthlyBudgetCents: 0, hideAmounts: true } };
  assert.deepEqual(decodeData(legacy).settings, { ...emptyData().settings, ...legacy.settings });
  const data = withSalary();
  data.transactions.push(purchase());
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  for (const settings of [
    { salaryDay: 0 }, { salaryDay: 32 }, { salaryDay: 1.5 }, { salaryDay: "5" },
    { monthlySalaryCents: -1 }, { monthlySalaryCents: "1000" },
    { salaryStartMonth: null }, { salaryStartMonth: "2026-13" },
  ]) assert.throws(() => decodeData({ ...data, settings: { ...data.settings, ...settings } }));
  for (const item of [
    purchase({ paymentMethod: "other" }),
    purchase({ type: "income", category: "salary" }),
    purchase({ source: "salary" }),
    purchase({ source: "unknown" }),
    purchase({ id: "salary:2026-11" }),
  ]) assert.throws(() => decodeData({ ...data, transactions: [item] }));
});

test("atualizações automáticas persistem em fila, repetem sem duplicar e mantêm dados em falhas", async () => {
  let today = "2026-11-01";
  let disk = withSalary();
  let visible = disk;
  let fail = false;
  let writes = 0;
  const session = new FinanceSession(disk, async (next) => {
    if (fail) throw new Error("disco indisponível");
    disk = next;
    writes++;
  }, (next) => { visible = next; }, () => today);
  today = "2026-12-06";
  fail = true;
  await assert.rejects(session.refreshSalary());
  assert.equal(visible.transactions.length, 1);
  assert.equal(disk.transactions[0].status, "pending");
  fail = false;
  await Promise.all([session.refreshSalary(), session.refreshSalary(), session.refreshSalary()]);
  assert.equal(writes, 1);
  assert.equal(disk.transactions.length, 2);
  assert.equal(summarize(disk.transactions).income, 700000);
  assert.deepEqual(visible, disk);
  await session.startDemo();
  await session.mutate((current) => updateFinanceSettings(current, { monthlySalaryCents: 99900 }, today));
  await session.refreshSalary();
  await session.exitDemo();
  assert.equal(writes, 1);
  assert.deepEqual(visible, disk);
});
