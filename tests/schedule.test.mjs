import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creditDebt, decodeData, emptyData, isFuturePendingOccurrence, launchDates,
  parseBackup, scheduledTransactions, serializeBackup, summarize, transactionsForMonth,
} from "../src/lib/finance.ts";

const fixed = { kind: "fixed", interval: "monthly", endDate: "2027-04-30" };
const installments = { kind: "installment", interval: "monthly", count: 3 };
const income = {
  id: "first", date: "2027-01-31", type: "income", category: "freelance",
  description: "Projeto", status: "paid", amountCents: 10001,
};

test("um fixo mantém o dia de referência após meses curtos e respeita a data final", () => {
  const items = scheduledTransactions(income, fixed, "series");
  assert.deepEqual(items.map((item) => item.date), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(items.map((item) => item.amountCents), [10001, 10001, 10001, 10001]);
  assert.deepEqual(items.map((item) => item.status), ["paid", "pending", "pending", "pending"]);
  assert.deepEqual(launchDates("2027-01-31", { ...fixed, endDate: "2027-03-30" }), ["2027-01-31", "2027-02-28"]);
  assert.deepEqual(launchDates("2028-01-31", installments), ["2028-01-31", "2028-02-29", "2028-03-31"]);
});

test("parcelas de uma receita conservam o total e seguem a frequência escolhida", () => {
  const items = scheduledTransactions(income, { ...installments, interval: "fortnightly" }, "series");
  assert.deepEqual(items.map((item) => item.date), ["2027-01-31", "2027-02-15", "2027-03-02"]);
  assert.deepEqual(items.map((item) => item.amountCents), [3334, 3334, 3333]);
  assert.equal(summarize(items).projected, 10001);
  assert.equal(summarize(items).income, 3334);
  assert.deepEqual(items.map((item) => item.occurrence.number), [1, 2, 3]);
});

test("cada parcela de uma despesa no cartão aparece na sua fatura do mês seguinte", () => {
  const items = scheduledTransactions({
    ...income, type: "expense", category: "food", paymentMethod: "credit", status: "pending",
  }, installments, "series");
  const data = { ...emptyData(), transactions: items };
  assert.equal(creditDebt(items, "2027-01").nextCents, 3334);
  assert.equal(creditDebt(items, "2027-02").nextCents, 3334);
  assert.equal(creditDebt(items, "2027-03").nextCents, 3333);
  assert.equal(summarize(transactionsForMonth(data, "2027-01")).pendingExpense, 0);
  assert.equal(summarize(transactionsForMonth(data, "2027-02")).pendingExpense, 3334);
});

test("programações inválidas não geram lançamentos parciais", () => {
  assert.throws(() => launchDates("2027-01-31", { ...fixed, endDate: "2027-01-30" }));
  assert.throws(() => launchDates("2027-01-31", { ...installments, count: 1 }));
  assert.throws(() => launchDates("2027-01-31", { ...fixed, interval: "weekly", endDate: "2100-12-31" }));
  assert.throws(() => launchDates("2100-12-31", installments));
  assert.throws(() => scheduledTransactions({ ...income, amountCents: 2 }, installments, "series"));
  assert.throws(() => scheduledTransactions({ ...income, type: "transfer" }, fixed, "series"));
});

test("cancelamento da série alcança as pendências a partir do selecionado e preserva baixas", () => {
  const items = scheduledTransactions(income, fixed, "series");
  items[2].status = "paid";
  const other = { ...items[3], occurrence: { ...items[3].occurrence, seriesId: "other" } };
  assert.deepEqual([...items, other].filter((item) => isFuturePendingOccurrence(item, items[1])), [items[1], items[3]]);
  assert.deepEqual(items.filter((item) => isFuturePendingOccurrence(item, items[2])), [items[3]]);
});

test("programação e tema sobrevivem ao backup e dados anteriores abrem no tema claro", () => {
  const data = emptyData();
  data.settings.theme = "dark";
  data.transactions = scheduledTransactions(income, installments, "series");
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  delete data.settings.theme;
  assert.equal(decodeData(data).settings.theme, "light");
  data.transactions[1].occurrence.number = 4;
  assert.throws(() => decodeData(data));
});
