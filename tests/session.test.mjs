import assert from "node:assert/strict";
import { test } from "node:test";
import { demoData, emptyData, parseBackup, serializeBackup, updateFinanceSettings } from "../src/lib/finance.ts";
import { FinanceSession } from "../src/lib/session.ts";

test("começar do zero preserva cadastros e preferências, sem recriar movimentações automáticas", async () => {
  const initial = demoData(new Date(2026, 11, 3));
  initial.transactions[2].tags = ["mercado"];
  initial.cards.push({ id: "card", name: "Cartão", icon: "card-outline", limitCents: 100000,
    closingDay: 20, dueDay: 2, paymentAccountId: initial.accounts[0].id });
  initial.investments.vaults.push({ id: "reserve", name: "Reserva" });
  initial.investments.operations.push({ id: "deposit", type: "deposit", date: "2026-12-01",
    amountCents: 1000, vaultId: "reserve", accountId: initial.accounts[0].id });
  const today = "2026-12-03";
  let disk = updateFinanceSettings(initial, { monthlySalaryCents: 500000, launchOrder: "asc", launchPeriod: "week", dailyBalance: true }, today);
  const session = new FinanceSession(disk, async (next) => { disk = next; }, () => {}, () => today);
  await session.clearMovements();
  await session.refreshSalary();
  assert.deepEqual(disk.transactions, []);
  assert.deepEqual(disk.investments.operations, []);
  assert.deepEqual(disk.investments.vaults, initial.investments.vaults);
  assert.deepEqual(disk.accounts, initial.accounts);
  assert.deepEqual(disk.cards, initial.cards);
  assert.deepEqual(disk.categories, initial.categories);
  assert.deepEqual(disk.savedTags, ["mercado"]);
  assert.deepEqual(parseBackup(serializeBackup(disk)), disk);
  assert.equal(disk.settings.launchOrder, "asc");
  assert.equal(disk.settings.launchPeriod, "week");
  assert.equal(disk.settings.dailyBalance, true);
});

test("excluir perfil fecha a sessão financeira e impede gravações enfileiradas de recriar o perfil", async () => {
  let disk = emptyData();
  const session = new FinanceSession(disk, async (next) => { disk = next; }, () => {});
  const clear = session.erase(async () => { disk = null; }, true);
  const write = session.mutate((data) => data);
  await clear;
  await assert.rejects(write, /encerrado/);
  assert.equal(disk, null);
});

test("gravações simultâneas preservam ambas as alterações", async () => {
  let disk = emptyData();
  let visible = emptyData();
  const session = new FinanceSession(
    disk,
    async (next) => {
      disk = next;
    },
    (next) => {
      visible = next;
    },
  );
  await Promise.all([
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, name: "Ana" },
    })),
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, monthlyBudgetCents: 200000 },
    })),
  ]);
  assert.equal(disk.settings.name, "Ana");
  assert.equal(disk.settings.monthlyBudgetCents, 200000);
  assert.deepEqual(visible, disk);
});

test("falha de gravação mantém os dados confirmados e permite uma nova tentativa", async () => {
  const initial = emptyData();
  let visible = initial;
  let fail = true;
  const session = new FinanceSession(
    initial,
    async () => {
      if (fail) throw new Error("disco indisponível");
    },
    (next) => {
      visible = next;
    },
  );
  await assert.rejects(
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, name: "Falhou" },
    })),
  );
  assert.deepEqual(visible, initial);
  fail = false;
  await session.mutate((current) => ({
    ...current,
    settings: { ...current.settings, monthlyBudgetCents: 50000 },
  }));
  assert.equal(visible.settings.name, "");
  assert.equal(visible.settings.monthlyBudgetCents, 50000);
});

test("demonstração nunca persiste exemplos nem substitui os dados pessoais", async () => {
  const initial = {
    ...emptyData(),
    settings: { ...emptyData().settings, name: "Ana", monthlyBudgetCents: 100000, hideAmounts: true },
  };
  let visible = initial;
  let demo = false;
  const writes = [];
  const session = new FinanceSession(
    initial,
    async (next) => {
      writes.push(next);
    },
    (next, isDemo) => {
      visible = next;
      demo = isDemo;
    },
  );
  await session.startDemo();
  assert.equal(demo, true);
  assert.ok(visible.transactions.length > 0);
  await session.mutate((current) => ({ ...current, transactions: [] }));
  await session.startDemo();
  await session.exitDemo();
  assert.equal(demo, false);
  assert.deepEqual(visible, initial);
  assert.equal(writes.length, 0);
});

test("trocas rápidas entre demo e dados reais mantêm a ordem e a integridade", async () => {
  let disk = emptyData();
  let visible = disk;
  const session = new FinanceSession(
    disk,
    async (next) => {
      disk = next;
    },
    (next) => {
      visible = next;
    },
  );
  await Promise.all([
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, name: "Ana" },
    })),
    session.startDemo(),
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, name: "Exemplo" },
    })),
    session.exitDemo(),
    session.mutate((current) => ({
      ...current,
      settings: { ...current.settings, hideAmounts: true },
    })),
  ]);
  assert.equal(disk.settings.name, "Ana");
  assert.equal(disk.settings.hideAmounts, true);
  assert.deepEqual(disk.transactions, []);
  assert.deepEqual(visible, disk);
});
