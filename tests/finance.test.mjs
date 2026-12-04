import assert from "node:assert/strict";
import { test } from "node:test";
import {
  categoryTotals,
  decodeData,
  demoData,
  emptyData,
  maskDate,
  monthlyTransactions,
  parseBackup,
  parseDate,
  parseMoney,
  serializeBackup,
  shiftMonth,
  summarize,
  todayISO,
} from "../src/lib/finance.ts";

test("valores monetários brasileiros preservam os centavos", () => {
  for (const [input, expected] of [
    ["0,01", 1],
    ["49,90", 4990],
    ["1.234,56", 123456],
    ["1.234", 123400],
    ["1234.56", 123456],
    ["R$ 50,00", 5000],
    ["0", 0],
    ["999999999,99", 99999999999],
  ])
    assert.equal(parseMoney(input), expected, input);
  for (const value of [
    "",
    "-10",
    "1e3",
    "4,999",
    "2.45,00",
    "abc",
    "1000000000,00",
    "Infinity",
  ])
    assert.equal(parseMoney(value), null, value);
});

test("datas inválidas são rejeitadas e mudanças de ano preservam o mês", () => {
  assert.equal(parseDate("29/02/2024"), "2024-02-29");
  for (const value of [
    "29/02/2025",
    "31/04/2026",
    "00/01/2026",
    "01/13/2026",
    "1/1/2026",
    "01/01/1899",
  ])
    assert.equal(parseDate(value), null);
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(todayISO(new Date(2026, 10, 26, 23, 30)), "2026-11-26");
  assert.equal(maskDate("26112026"), "26/11/2026");
});

test("saldo realizado e previsto separam os pendentes e não incluem metas", () => {
  const data = demoData(new Date(2026, 10, 26));
  const totals = summarize(monthlyTransactions(data.transactions, "2026-11"));
  assert.deepEqual(totals, {
    income: 665000,
    expense: 221040,
    pendingIncome: 0,
    pendingExpense: 11990,
    balance: 443960,
    projected: 431970,
  });
  assert.equal(monthlyTransactions(data.transactions, "2026-12").length, 0);
  assert.equal(
    categoryTotals(data.transactions).reduce(
      (sum, category) => sum + category.total,
      0,
    ),
    totals.expense + totals.pendingExpense,
  );
  const pending = {
    ...data.transactions[0],
    id: "pending-income",
    status: "pending",
    amountCents: 12345,
  };
  assert.equal(
    summarize([...data.transactions, pending]).projected,
    totals.projected + 12345,
  );
});

test("somas financeiras usam centavos inteiros", () => {
  const item = demoData().transactions[0];
  assert.equal(
    summarize([
      { ...item, amountCents: 10 },
      { ...item, amountCents: 20 },
    ]).income,
    30,
  );
});

test("backup preserva todos os registros e preferências", () => {
  const data = demoData(new Date(2026, 10, 26));
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  assert.deepEqual(decodeData(emptyData()), emptyData());
});

test("restaura backups antigos e cópias dos dados locais com BOM", () => {
  const legacy = {
    schemaVersion: 1,
    transactions: [{ id: "vale", description: "Mercado", amountCents: 12345,
      date: "2026-11-26", type: "expense", category: "food", status: "pending" }],
    goals: [{ id: "meta", name: "Reserva", savedCents: 12000, targetCents: 50000 }],
    settings: { name: "Ana", monthlyBudgetCents: 40000, hideAmounts: true },
  };
  for (const contents of [legacy, { app: "appfinan", version: 1, data: legacy }]) {
    const restored = parseBackup(`\uFEFF${JSON.stringify(contents)}`);
    assert.deepEqual(restored, {
      ...emptyData(),
      transactions: legacy.transactions,
      goals: legacy.goals,
      settings: { ...emptyData().settings, ...legacy.settings },
    });
    assert.deepEqual(parseBackup(serializeBackup(restored)), restored);
  }
  assert.throws(() => parseBackup(JSON.stringify({ ...legacy, app: "other" })));
  assert.throws(() => parseBackup(JSON.stringify({ ...legacy, settings: {} })));
  assert.throws(() => parseBackup(JSON.stringify({ app: "appfinan", version: 2, data: legacy })), /versão do backup/);
});

test("backup rejeita duplicatas, valores corrompidos e versões incompatíveis", () => {
  const data = demoData();
  const invalid = [
    { ...data, schemaVersion: 2 },
    { ...data, transactions: [data.transactions[0], data.transactions[0]] },
    { ...data, transactions: [{ ...data.transactions[0], amountCents: 1.1 }] },
    { ...data, transactions: [{ ...data.transactions[0], amountCents: -10 }] },
    { ...data, transactions: [{ ...data.transactions[0], category: "food" }] },
    {
      ...data,
      transactions: [{ ...data.transactions[0], date: "2026-02-30" }],
    },
    { ...data, transactions: [{ ...data.transactions[0], status: "unknown" }] },
    {
      ...data,
      goals: [{ ...data.goals[0], savedCents: data.goals[0].targetCents + 1 }],
    },
    { ...data, settings: { ...data.settings, monthlyBudgetCents: "100" } },
  ];
  for (const value of invalid) assert.throws(() => decodeData(value));
  assert.throws(() => parseBackup("{bad json"));
  assert.throws(() =>
    parseBackup(JSON.stringify({ app: "other", version: 1, data })),
  );
});
