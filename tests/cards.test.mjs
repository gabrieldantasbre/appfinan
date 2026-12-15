import assert from "node:assert/strict";
import { test } from "node:test";
import { cardOverview } from "../src/lib/card-overview.ts";
import { cardUsage } from "../src/lib/cards.ts";
import { accountBalances } from "../src/lib/accounts.ts";
import { agendaMonth } from "../src/lib/agenda.ts";
import { launchPeriodItems } from "../src/lib/launch-view.ts";
import { adjustInstallmentInvoices, invoiceAdjustment, saveManualTransaction } from "../src/lib/transactions.ts";
import { decodeData, demoData, emptyData, parseBackup, scheduledTransactions, serializeBackup, summarize, transactionsForMonth, withCardInvoice } from "../src/lib/finance.ts";

const card = {
  id: "travel-card", name: "Viagens", icon: "airplane-outline", limitCents: 250050,
  closingDay: 31, dueDay: 10, paymentAccountId: "demo-inter",
};

const credit = (id, data = {}) => ({
  id, description: "Compra", type: "expense", category: "food", paymentMethod: "credit",
  date: "2026-12-08", amountCents: 100, status: "pending", ...data,
});

const december = "2026-12-13";
const billingCard = { ...card, closingDay: 10, dueDay: 5 };
const clothing = credit("clothing", { description: "Roupa", category: "shopping", date: december,
  amountCents: 10001, cardId: card.id, accountId: card.paymentAccountId });
const twice = { kind: "installment", interval: "monthly", count: 2 };

test("roupa em 2x em dezembro entra em janeiro e fevereiro, com ou sem baixa antecipada", () => {
  for (const status of ["pending", "paid"]) {
    const initial = { ...demoData(), cards: [billingCard], transactions: [] };
    const result = saveManualTransaction(initial, { ...clothing, status }, twice, false, december);
    const data = parseBackup(serializeBackup(result.data));
    assert.equal(result.saved.invoiceDate, "2027-01-05");
    assert.deepEqual(data.transactions.map(t => t.invoiceDate), ["2027-01-05", "2027-02-05"]);
    assert.deepEqual(data.transactions.map(t => t.status), [status, "pending"]);
    const months = ["2026-12", "2027-01", "2027-02", "2027-03"];
    assert.deepEqual(months.map(month => {
      const totals = summarize(transactionsForMonth(data, month, december));
      return totals.expense + totals.pendingExpense;
    }), [0, 5001, 5000, 0]);
    assert.deepEqual(agendaMonth(data, "2027-01", december).map(e => e.date), ["2027-01-05"]);
    assert.equal(launchPeriodItems(data, "2027-02-05", "day", december)[0].occurrence.number, 2);
    const overview = cardOverview(data, december);
    assert.equal(overview.totals.nextDueCents + overview.totals.nextPaidCents, 5001);
    assert.equal(overview.totals.usedCents, status === "paid" ? 5000 : 10001);
  }
});

test("o primeiro vencimento mensal padrão independe do fechamento e recupera o dia 31 após fevereiro", () => {
  for (const day of ["09","10","11"]) {
    const buy = { ...clothing, date: "2027-12-" + day };
    const entries = scheduledTransactions(buy, { ...twice, count: 3 }, "leap", { ...billingCard, dueDay: 31 });
    assert.deepEqual(entries.map(t => t.invoiceDate), ["2028-01-31", "2028-02-29", "2028-03-31"]);
  }
  assert.throws(() => scheduledTransactions({ ...clothing, date: "2100-11-05" }, twice, "limit", billingCard));
  assert.equal(withCardInvoice(clothing, billingCard).invoiceDate, "2027-02-05");
});

test("corrigir uma compra existente exige escolha explícita e conserva baixas, valores e outras séries", () => {
  const initial = { ...demoData(), cards: [billingCard], transactions: [] };
  const old = saveManualTransaction(initial, { ...clothing, status: "paid" },
    { ...twice, firstInvoice: "closing" }, false, december).data;
  old.transactions.push(withCardInvoice({ ...clothing, id: "other" }, billingCard));
  const data = parseBackup(serializeBackup(old));
  const first = data.transactions[0];
  const edit = { ...first, description: "Roupa de verão" };
  assert.equal(saveManualTransaction(data, edit).saved.invoiceDate, "2027-02-05");
  assert.equal(invoiceAdjustment(data, first).last, "2027-02-05");
  const adjusted = adjustInstallmentInvoices(data, edit);
  const saved = saveManualTransaction(adjusted, edit, undefined, false, december);
  assert.equal(saved.saved.invoiceDate, "2027-01-05");
  assert.equal(saved.saved.paidOn, december);
  assert.deepEqual(saved.data.transactions.map(t => t.invoiceDate), ["2027-01-05","2027-02-05","2027-02-05"]);
  assert.deepEqual(saved.data.transactions.map(t => t.amountCents), [5001,5000,10001]);
  assert.deepEqual(accountBalances(saved.data, december), accountBalances(data, december));
  assert.deepEqual(parseBackup(serializeBackup(saved.data)), saved.data);
  assert.equal(invoiceAdjustment(saved.data, saved.saved), null);
  assert.equal(first.invoiceDate, "2027-02-05");
  assert.equal(invoiceAdjustment({ ...data, transactions: [first] }, first), null);
  assert.throws(() => adjustInstallmentInvoices(data, { ...edit, date: "2026-12-14" }));
  const unknownPayment = { ...first, paidOn: undefined };
  assert.equal(invoiceAdjustment({ ...data, transactions: [unknownPayment, data.transactions[1]] }, unknownPayment), null);
});

test("backups preservam cartões manuais com e sem conta padrão", () => {
  const data = demoData();
  data.cards = [card, { ...card, id: "secondary", limitCents: 0, paymentAccountId: null }];
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
});

test("cada cartão desconta compras abertas e parcelas já contratadas, liberando as pagas", () => {
  const today = "2026-12-03";
  const purchase = { ...demoData().transactions[2], date: today, amountCents: 30000, cardId: card.id,
    paymentMethod: "credit", status: "pending" };
  const secondCard = { ...card, id: "other" };
  const series = scheduledTransactions(purchase, { kind: "installment", interval: "monthly", count: 3 }, "series", card);
  const upcoming = scheduledTransactions({ ...purchase, date: "2026-12-12" },
    { kind: "installment", interval: "monthly", count: 2 }, "upcoming", card);
  const extra = [
    { ...purchase, cardId: secondCard.id, amountCents: 750 },
    { ...purchase, cardId: undefined, amountCents: 500 },
    { ...purchase, date: "2026-12-20", amountCents: 999 },
    ...upcoming,
  ];
  assert.deepEqual(cardUsage([...series, ...extra], today), new Map([[card.id, 30000], [secondCard.id, 750]]));
  assert.equal(cardUsage([{ ...series[0], status: "paid" }, ...series.slice(1), ...extra], today).get(card.id), 20000);
  const data = { ...demoData(), cards: [card], transactions: series.slice(1) };
  const restored = parseBackup(serializeBackup(data));
  assert.equal(cardUsage(restored.transactions, today).get(card.id), 20000);
});
test("dados anteriores ao cadastro de cartões mantêm os lançamentos", () => {
  const data = demoData();
  const { cards, ...legacy } = data;
  assert.deepEqual(cards, []);
  assert.deepEqual(decodeData(legacy), data);
});

test("a restauração rejeita cartões inválidos e vínculos com contas inexistentes", () => {
  const data = demoData();
  for (const overrides of [
    { name: " " }, { icon: "unknown" }, { limitCents: -1 }, { limitCents: 2.5 },
    { closingDay: 0 }, { closingDay: 10.5 }, { dueDay: 32 }, { dueDay: "10" },
    { paymentAccountId: "missing" }, { paymentAccountId: undefined },
  ]) {
    assert.throws(() => decodeData({ ...data, cards: [{ ...card, ...overrides }] }));
  }
  assert.throws(() => decodeData({ ...data, cards: [card, card] }));
});

test("a visão geral separa limite comprometido, gastos da fatura atual e pendências do próximo mês", () => {
  const data = emptyData();
  const other = { ...card, id: "outro", limitCents: 500 };
  data.cards = [card, other];
  data.settings.monthlySalaryCents = 16000;
  const series = scheduledTransactions(credit("first", { amountCents: 12002 }),
    { kind: "installment", interval: "monthly", count: 3 }, "series", card);
  data.transactions = [
    ...series,
    withCardInvoice(credit("future", { date: "2026-12-20", amountCents: 3200 }), card),
    credit("old-cycle", { date: "2026-11-30", invoiceDate: "2027-01-20", amountCents: 99, cardId: card.id }),
    credit("prepaid", { invoiceDate: "2027-01-05", amountCents: 1500, cardId: card.id, status: "paid" }),
    credit("current-paid", { date: "2026-11-22", invoiceDate: "2026-12-10", amountCents: 5000, cardId: card.id, status: "paid" }),
    credit("other-current", { date: "2026-11-25", invoiceDate: "2026-12-10", amountCents: 700, cardId: other.id }),
    credit("overdue", { date: "2026-10-08", invoiceDate: "2026-11-10", amountCents: 200, cardId: card.id }),
    credit("unassigned", { amountCents: 1500 }),
    credit("unassigned-current", { date: "2026-11-25", amountCents: 500 }),
    credit("cash", { date: "2027-01-10", paymentMethod: undefined, amountCents: 12000 }),
  ];

  const summary = cardOverview(data, "2026-12-10");
  assert.equal(summary.nextMonth, "2027-01");
  assert.deepEqual(summary.totals, {
    limitCents: 250550, usedCents: 13001, availableCents: 237749, overLimitCents: 200,
    currentSpentCents: 6200, nextDueCents: 8800, nextPaidCents: 1500,
  });
  assert.deepEqual(summary.byCard.get(card.id), {
    limitCents: 250050, usedCents: 12301, availableCents: 237749, overLimitCents: 0,
    currentSpentCents: 5000, nextDueCents: 7300, nextPaidCents: 1500, dueDates: ["2027-01-10", "2027-01-20"],
  });
  assert.deepEqual(summary.byCard.get(other.id).dueDates, []);
  assert.deepEqual(summary.unassigned, { currentSpentCents: 500, nextDueCents: 1500, nextPaidCents: 0 });
  assert.equal(summary.salaryShare, 0.55);
  assert.equal(summary.alert, "high");
});

test("o alerta reage ao salário e às baixas, inclusive para compras sem cartão vinculado", () => {
  const data = emptyData();
  data.transactions = [credit("legacy", { amountCents: 50001 })];
  const summary = () => cardOverview(data, "2026-12-10");
  assert.equal(summary().salaryShare, null);
  assert.equal(summary().alert, null);
  assert.equal(summary().totals.nextDueCents, 50001);
  data.settings.monthlySalaryCents = 100003;
  assert.equal(summary().alert, null);
  data.settings.monthlySalaryCents = 100002;
  assert.equal(summary().alert, "high");
  data.settings.monthlySalaryCents = 50001;
  assert.equal(summary().alert, "critical");
  data.transactions[0].status = "paid";
  assert.equal(summary().alert, null);
  assert.equal(summary().totals.nextDueCents, 0);
  assert.equal(summary().totals.nextPaidCents, 50001);
});

test("parcelas mensais avançam uma fatura por mês mesmo quando a data cai em um mês curto", () => {
  const billing = { ...card, closingDay: 30, dueDay: 25 };
  const purchase = credit("late", { date: "2027-01-31", amountCents: 10001 });
  const monthly = { kind: "installment", interval: "monthly", count: 2, firstInvoice: "closing" };
  const entries = scheduledTransactions(purchase, monthly, "late-series", billing);
  assert.deepEqual(entries.map((entry) => entry.date), ["2027-01-31", "2027-02-28"]);
  assert.deepEqual(entries.map((entry) => entry.invoiceDate), ["2027-03-25", "2027-04-25"]);
  assert.deepEqual(entries.map((entry) => entry.amountCents), [5001, 5000]);

  const data = { ...emptyData(), cards: [billing], transactions: entries };
  assert.equal(cardOverview(data, "2027-02-12").totals.nextDueCents, 5001);
  assert.equal(cardOverview(data, "2027-03-12").totals.nextDueCents, 5000);
  assert.equal(withCardInvoice({ ...entries[1], amountCents: 5100 }, { ...billing, dueDay: 26 }, entries[1]).invoiceDate, "2027-04-25");
  assert.throws(() => scheduledTransactions({ ...purchase, date: "2100-11-30" }, monthly, "out-of-range", billing));

  for (const plan of [
    { ...monthly, interval: "weekly" }, { ...monthly, interval: "fortnightly" },
    { kind: "fixed", interval: "monthly", endDate: "2027-02-28" },
  ]) {
    const otherEntries = scheduledTransactions(purchase, plan, "other-series", billing);
    assert.deepEqual(otherEntries.map((entry) => entry.invoiceDate), ["2027-03-25", "2027-03-25"]);
  }
});
