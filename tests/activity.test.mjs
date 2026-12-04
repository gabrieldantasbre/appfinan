import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeData, emptyData, parseBackup, scheduledTransactions, serializeBackup, updateFinanceSettings } from "../src/lib/finance.ts";
import { FinanceSession } from "../src/lib/session.ts";

const account = { id: "cash", name: "Conta principal", bankId: "other", icon: "wallet", openingBalanceCents: 0, includeInTotal: true };
const entry = { id: "purchase", type: "expense", description: "Supermercado", date: "2026-11-15", category: "food", accountId: account.id, amountCents: 12000, status: "pending" };

function fixture(initial = emptyData()) {
  let disk = initial;
  let fail = false;
  const session = new FinanceSession(initial, async (next) => {
    if (fail) throw new Error("Falha na gravação");
    disk = next;
  }, () => undefined, () => "2026-11-28");
  return { session, read: () => disk, failWrites: () => { fail = true; } };
}

test("criação, alteração de status e exclusão mantêm o histórico mesmo após remover o lançamento", async () => {
  const { session, read } = fixture();
  await session.mutate((state) => ({ ...state, accounts: [account] }));
  await session.mutate((state) => ({ ...state, transactions: [entry] }));
  await session.mutate((state) => ({ ...state, transactions: [{ ...entry, status: "paid" }] }));
  await session.mutate((state) => ({ ...state, transactions: [{ ...entry, status: "paid" }] }));
  await session.mutate((state) => ({ ...state, transactions: [] }));
  assert.deepEqual(read().activity.map(({ title, detail }) => [title, detail]), [
    ["Lançamento excluído", "Supermercado"], ["Despesa marcada como paga", "Supermercado"],
    ["Despesa registrada", "Supermercado"], ["Conta criada", "Conta principal"],
  ]);
});

test("séries programadas registram uma ação e o salário automático gera eventos sem duplicação", async () => {
  const { session, read } = fixture({ ...emptyData(), accounts: [account] });
  const entries = scheduledTransactions(entry, { kind: "installment", interval: "monthly", count: 3 }, "series");
  await session.mutate((state) => ({ ...state, transactions: entries }));
  assert.equal(read().activity[0].title, "Série programada");
  assert.equal(read().activity[0].detail, "Supermercado · 3 lançamentos");
  await session.mutate((state) => updateFinanceSettings(state, { monthlySalaryCents: 100000 }, "2026-11-28"));
  await session.refreshSalary();
  await session.refreshSalary();
  assert.equal(read().activity.filter((item) => item.title === "Salário automático registrado").length, 1);
});

test("restauração combina os históricos sem duplicatas e registra a operação", async () => {
  const { session, read } = fixture();
  await session.mutate((state) => ({ ...state, accounts: [account] }));
  const backup = parseBackup(serializeBackup(read()));
  await session.recordBackupExport();
  await session.restore(backup);
  assert.deepEqual(read().activity.map((record) => record.title), [
    "Backup restaurado", "Exportação de backup iniciada", "Conta criada",
  ]);
  assert.deepEqual(decodeData({ ...backup, activity: undefined }).activity, []);
  assert.throws(() => decodeData({ ...backup, activity: [{ ...backup.activity[0], at: "invalido" }] }));
});

test("falhas e ações na demonstração preservam o histórico pessoal", async () => {
  const { session, read, failWrites } = fixture();
  await session.mutate((state) => ({ ...state, accounts: [account] }));
  const saved = read();
  await session.startDemo();
  await session.mutate((state) => ({ ...state, settings: { ...state.settings, name: "Teste" } }));
  await session.exitDemo();
  assert.equal(read(), saved);
  failWrites();
  await assert.rejects(session.mutate((state) => ({ ...state, accounts: [] })), /Falha na gravação/);
  assert.equal(read(), saved);
  assert.equal(saved.activity.length, 1);
});
