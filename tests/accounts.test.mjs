import assert from "node:assert/strict";
import { test } from "node:test";
import { accountBalances, accountMatches, dailyAccountBalances, filterLaunches, generalBalance } from "../src/lib/accounts.ts";
import { categoryTotals, decodeData, emptyData, parseBackup, parseBalance, serializeBackup, summarize, updateFinanceSettings } from "../src/lib/finance.ts";
import { FinanceSession } from "../src/lib/session.ts";
import { launchDateRange, launchPeriodItems, sortLaunches } from "../src/lib/launch-view.ts";

const account = (id, changes = {}) => ({ id, name: id, bankId: "inter", icon: "bank", openingBalanceCents: 100000, includeInTotal: true, ...changes });
const launch = (id, changes = {}) => ({ id, type: "expense", description: "Alimentação", amountCents: 12345, category: "food", date: "2026-11-27", status: "paid", accountId: "inter", ...changes });
const fixture = () => ({ ...emptyData(), accounts: [account("inter"), account("nubank", { bankId: "nubank", openingBalanceCents: 50000 })] });

test("a ordem é aplicada pela data, e a semana cruza o mês sem perder faturas", () => {
  const data = fixture();
  data.transactions = [
    launch("credit", { date: "2026-11-10", invoiceDate: "2026-12-01", paymentMethod: "credit" }),
    launch("day-3", { date: "2026-12-03" }),
    launch("day-1", { date: "2026-11-30" }),
    launch("outside", { date: "2026-12-07" }),
  ];
  assert.deepEqual(launchDateRange("2026-12-03", "week"), { start: "2026-11-30", end: "2026-12-06" });
  const items = launchPeriodItems(data, "2026-12-03", "week", "2026-12-03");
  assert.deepEqual(sortLaunches(items, "asc").map((item) => item.id), ["credit", "day-1", "day-3"]);
  assert.deepEqual(sortLaunches(items, "desc").map((item) => item.id), ["day-3", "day-1", "credit"]);
  assert.deepEqual(launchPeriodItems(data, "2026-12-01", "day", "2026-12-03").map((item) => item.id), ["credit"]);
});

test("o saldo diário por conta equivale ao saldo de fim do dia e mantém os filtros de movimentação separados", () => {
  const data = fixture();
  data.accounts[1].includeInTotal = false;
  data.transactions = [
    launch("transfer", { type: "transfer", category: "transfer", destinationAccountId: "nubank", amountCents: 10000 }),
    launch("pending", { status: "pending", amountCents: 1000000 }),
    launch("credit", { date: "2026-11-26", invoiceDate: "2026-12-01", paymentMethod: "credit", amountCents: 3000 }),
  ];
  const dates = ["2026-12-01", "2026-11-26", "2026-11-27"];
  for (const date of dates) {
    const balances = accountBalances(data, date);
    assert.equal(dailyAccountBalances(data, dates, "all").get(date), generalBalance(data.accounts, balances));
    assert.equal(dailyAccountBalances(data, dates, "nubank").get(date), balances.get("nubank"));
  }
});

test("saldos iniciais aceitam valores negativos sem perder centavos", () => {
  assert.equal(parseBalance("-1.234,56"), -123456);
  assert.equal(parseBalance("R$ -100,10"), -10010);
  assert.equal(parseBalance("1000,01"), 100001);
  for (const input of ["--1", "-abc", "-1e3", "1000000000,00"]) assert.equal(parseBalance(input), null);
  const data = fixture();
  data.accounts[0].openingBalanceCents = -500;
  assert.equal(decodeData(data).accounts[0].openingBalanceCents, -500);
});

test("cada conta soma receitas e desconta despesas realizadas sem incluir pendentes ou futuras", () => {
  const data = fixture();
  data.transactions = [
    launch("expense"),
    launch("income", { type: "income", category: "salary", amountCents: 50000 }),
    launch("pending", { status: "pending", amountCents: 999999 }),
    launch("future", { date: "2026-12-01", amountCents: 999999 }),
    launch("unassigned", { accountId: undefined }),
    launch("other", { accountId: "nubank", amountCents: 5000 }),
  ];
  const balances = accountBalances(data, "2026-11-27");
  assert.equal(balances.get("inter"), 137655);
  assert.equal(balances.get("nubank"), 45000);
  assert.equal(generalBalance(data.accounts, balances), 182655);
});

test("conta fora do saldo geral continua com saldo próprio e histórico", () => {
  const data = fixture();
  data.accounts[1].includeInTotal = false;
  data.transactions = [launch("other", { accountId: "nubank", amountCents: 15000 })];
  const balances = accountBalances(data, "2026-11-27");
  assert.equal(balances.get("nubank"), 35000);
  assert.equal(generalBalance(data.accounts, balances), 100000);
  assert.equal(data.transactions.length, 1);
});

test("transferência movimenta as duas contas sem gerar receita, despesa ou gasto por categoria", () => {
  const data = fixture();
  data.transactions = [launch("transfer", { type: "transfer", category: "transfer", destinationAccountId: "nubank", amountCents: 25000 })];
  const valid = decodeData(data);
  const balances = accountBalances(valid, "2026-11-27");
  assert.equal(balances.get("inter"), 75000);
  assert.equal(balances.get("nubank"), 75000);
  assert.equal(generalBalance(valid.accounts, balances), 150000);
  assert.deepEqual(summarize(valid.transactions), { income: 0, expense: 0, pendingIncome: 0, pendingExpense: 0, balance: 0, projected: 0 });
  assert.deepEqual(categoryTotals(valid.transactions), []);
  valid.transactions[0].status = "pending";
  assert.equal(accountBalances(valid, "2026-11-27").get("inter"), 100000);
  assert.equal(accountBalances(valid, "2026-11-27").get("nubank"), 50000);
});

test("edição e exclusão de uma transferência revertem ambos os lados de forma atômica", async () => {
  const initial = fixture();
  let disk = initial;
  const session = new FinanceSession(initial, async (next) => { disk = next; }, () => {}, () => "2026-11-27");
  await session.mutate((current) => ({ ...current, transactions: [launch("transfer", { type: "transfer", category: "transfer", destinationAccountId: "nubank", amountCents: 25000 })] }));
  assert.equal(accountBalances(disk, "2026-11-27").get("inter"), 75000);
  await session.mutate((current) => ({ ...current, transactions: current.transactions.map((item) => ({ ...item, amountCents: 10000 })) }));
  assert.equal(accountBalances(disk, "2026-11-27").get("inter"), 90000);
  assert.equal(accountBalances(disk, "2026-11-27").get("nubank"), 60000);
  await session.mutate((current) => ({ ...current, transactions: [] }));
  assert.equal(accountBalances(disk, "2026-11-27").get("inter"), 100000);
  assert.equal(accountBalances(disk, "2026-11-27").get("nubank"), 50000);
});

test("cartão afeta o saldo da conta no mês da fatura e apenas depois de pago", () => {
  const data = fixture();
  data.transactions = [launch("credit", { paymentMethod: "credit", status: "pending" })];
  assert.equal(accountBalances(data, "2026-12-27").get("inter"), 100000);
  data.transactions[0].status = "paid";
  assert.equal(accountBalances(data, "2026-11-27").get("inter"), 100000);
  assert.equal(accountBalances(data, "2026-12-01").get("inter"), 87655);
});

test("salário pode ser vinculado à conta escolhida sem alterar meses anteriores", () => {
  let data = updateFinanceSettings(fixture(), { monthlySalaryCents: 350000, salaryDay: 5, salaryAccountId: "inter" }, "2026-10-01");
  data = updateFinanceSettings(data, { salaryAccountId: "nubank" }, "2026-11-27");
  assert.equal(data.transactions.find((item) => item.date.startsWith("2026-10")).accountId, "inter");
  assert.equal(data.transactions.find((item) => item.date.startsWith("2026-11")).accountId, "nubank");
  const balances = accountBalances(data, "2026-11-27");
  assert.equal(balances.get("inter"), 450000);
  assert.equal(balances.get("nubank"), 400000);
});

test("filtros combinam origem, tipo, categoria, tag e busca sem acentos", () => {
  const items = [
    launch("food", { tags: ["casa"], note: "Feira de sábado" }),
    launch("pending", { status: "pending", accountId: "nubank", tags: ["casa"] }),
    launch("transfer", { type: "transfer", category: "transfer", destinationAccountId: "nubank" }),
    launch("legacy", { accountId: undefined }),
  ];
  const all = { account: "all", type: "all", category: "all", tag: "all", search: "" };
  assert.deepEqual(filterLaunches(items, { ...all, account: "inter", type: "expense", category: "food", tag: "casa", search: "sabado" }).map((item) => item.id), ["food"]);
  assert.equal(filterLaunches(items, { ...all, type: "pending" })[0].id, "pending");
  assert.equal(accountMatches(items[2], "nubank"), true);
  assert.equal(filterLaunches(items, { ...all, account: "unassigned" })[0].id, "legacy");
});

test("backup preserva contas, transferências, observações e tags; versões anteriores migram", () => {
  const data = fixture();
  data.transactions = [launch("transfer", { type: "transfer", category: "transfer", destinationAccountId: "nubank", tags: ["reserva"], note: "Guardar dinheiro" })];
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  const old = { ...emptyData(), transactions: [launch("legacy", { accountId: undefined })] };
  delete old.accounts;
  delete old.settings.salaryAccountId;
  const migrated = decodeData(old);
  assert.deepEqual(migrated.accounts, []);
  assert.equal(migrated.settings.salaryAccountId, null);
  assert.equal(migrated.transactions[0].accountId, undefined);
});

test("validação rejeita referências inválidas, transferências para a mesma conta e dados corrompidos", () => {
  const data = fixture();
  for (const change of [
    { accountId: "missing" }, { type: "transfer", category: "transfer" },
    { type: "transfer", category: "transfer", destinationAccountId: "inter" },
    { type: "transfer", category: "transfer", destinationAccountId: "missing" },
    { destinationAccountId: "nubank" },
    { type: "transfer", category: "transfer", destinationAccountId: "nubank", paymentMethod: "credit" },
    { tags: ["casa", " casa"] }, { tags: ["x".repeat(25)] }, { note: "x".repeat(501) },
  ]) assert.throws(() => decodeData({ ...data, transactions: [launch("bad", change)] }));
  for (const change of [
    { bankId: "missing" }, { icon: "missing" }, { openingBalanceCents: 1.5 },
    { openingBalanceCents: Number.MAX_SAFE_INTEGER }, { includeInTotal: "false" },
  ]) assert.throws(() => decodeData({ ...data, accounts: [account("inter", change)] }));
  assert.throws(() => decodeData({ ...data, settings: { ...data.settings, salaryAccountId: "missing" } }));
  assert.throws(() => decodeData({ ...data, accounts: [account("inter"), account("inter")] }));
});

test("remover conta com referência inválida não persiste nem perde o lançamento", async () => {
  const initial = fixture();
  initial.transactions = [launch("existing")];
  let writes = 0;
  const session = new FinanceSession(initial, async () => { writes++; }, () => {}, () => "2026-11-27");
  await assert.rejects(session.mutate((current) => ({ ...current, accounts: [] })));
  assert.equal(writes, 0);
  assert.equal(initial.transactions.length, 1);
});
