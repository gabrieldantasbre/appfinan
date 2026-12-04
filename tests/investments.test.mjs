import assert from "node:assert/strict";
import { test } from "node:test";
import { accountBalances, filterLaunches } from "../src/lib/accounts.ts";
import { decodeData, emptyData, parseBackup, serializeBackup, summarize, transactionsForMonth } from "../src/lib/finance.ts";
import { goalProgress, investmentPortfolio } from "../src/lib/investments.ts";
import { FinanceSession } from "../src/lib/session.ts";

const july = "2026-07";
const purchase = { id: "purchase", accountId: "cash", date: `${july}-01`, type: "buy", ticker: "ABCD3", quantity: 3, priceCents: 1000 };
const secondPurchase = { ...purchase, id: "purchase-2", date: `${july}-02`, quantity: 2, priceCents: 1200 };
const sale = { ...purchase, id: "sale", date: `${july}-04`, type: "sell", quantity: 2, priceCents: 1500 };
const deposit = { id: "deposit", date: `${july}-01`, accountId: "cash", type: "deposit", vaultId: "reserve", amountCents: 20000 };
const withdrawal = { ...deposit, id: "withdrawal", date: `${july}-05`, type: "withdraw", amountCents: 5000 };

function fixture() {
  return {
    ...emptyData(),
    accounts: [{ id: "cash", name: "Conta", bankId: "other", icon: "wallet", openingBalanceCents: 50000, includeInTotal: true }],
    goals: [{ id: "trip", name: "Viagem", targetCents: 100000, savedCents: 2000 }],
    investments: {
      vaults: [{ id: "reserve", name: "Reserva", goalId: "trip" }],
      quotes: [{ ticker: "ABCD3", priceCents: 1340, date: `${july}-05` }],
      operations: [purchase, secondPurchase, sale, deposit, withdrawal],
    },
  };
}

test("compras, venda parcial e cotação preservam o custo médio da posição", () => {
  const data = fixture();
  const beforeQuote = investmentPortfolio(data.investments, `${july}-04`);
  assert.equal(beforeQuote.stocksCents, 3240);
  assert.equal(beforeQuote.stocks[0].quote, undefined);
  const portfolio = investmentPortfolio(data.investments, `${july}-05`);
  assert.deepEqual(portfolio.stocks[0], {
    ticker: "ABCD3", quantity: 3, costCents: 3240, averagePriceCents: 1080,
    valueCents: 4020, quote: data.investments.quotes[0],
  });
  assert.equal(portfolio.vaultsCents, 15000);
  assert.equal(goalProgress(data.investments, portfolio.vaultBalances, data.goals[0]).savedCents, 15000);
});

test("movimentações aparecem no extrato como transferências e alteram o saldo da conta uma vez", () => {
  const data = fixture();
  assert.equal(accountBalances(data, `${july}-05`).get("cash"), 32600);
  const monthly = transactionsForMonth(data, july, `${july}-30`);
  assert.equal(monthly.length, 5);
  assert.equal(filterLaunches(monthly, { account: "cash", type: "transfer", category: "all", tag: "all", search: "" }).length, 5);
  assert.ok(monthly.every((item) => item.source === "investment"));
  assert.deepEqual(summarize(monthly), { income: 0, expense: 0, pendingIncome: 0, pendingExpense: 0, balance: 0, projected: 0 });
});

test("backup mantém o histórico, vínculos e cotações e carrega dados anteriores", () => {
  const data = fixture();
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  const legacy = { ...data, investments: undefined };
  assert.deepEqual(decodeData(legacy).investments, emptyData().investments);
  assert.throws(() => decodeData({ ...data, accounts: [] }));
  assert.throws(() => decodeData({ ...data, goals: [] }));
});

test("editar o histórico rejeita vendas e retiradas acima da posição na data e mantém os registros gravados", async () => {
  const data = fixture();
  let persisted = data;
  const session = new FinanceSession(data, async (next) => { persisted = next; }, () => undefined, () => `${july}-30`);
  const edit = (operation) => session.mutate((current) => ({
    ...current, investments: { ...current.investments, operations: current.investments.operations.map((item) => item.id === operation.id ? operation : item) },
  }));
  await assert.rejects(edit({ ...sale, date: "2026-06-30" }), /venda de ABCD3/);
  await assert.rejects(edit({ ...deposit, amountCents: 4000 }), /retirada supera o saldo/);
  assert.equal(persisted, data);
  await edit({ ...deposit, amountCents: 25000 });
  assert.equal(investmentPortfolio(persisted.investments).vaultsCents, 20000);
});
