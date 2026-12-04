import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFinanAICommand } from "../src/lib/finan-ai/orchestrator.ts";
import { decodeData, emptyData, parseBackup, serializeBackup } from "../src/lib/finance.ts";
import { FinanceSession } from "../src/lib/session.ts";

const today = "2026-11-30";
const now = new Date("2026-11-30T13:00:00Z");
const account = { id: "nubank", name: "Nubank", bankId: "nubank", icon: "wallet", openingBalanceCents: 170000, includeInTotal: true };
const otherAccount = { ...account, id: "inter", name: "Inter", bankId: "inter", openingBalanceCents: 0 };

function setup() {
  let state = { ...emptyData(), accounts: [account] };
  let fail = false;
  let commits = 0;
  const session = new FinanceSession(state, async (next) => {
    if (fail) throw new Error("Falha simulada da gravação");
    commits += 1;
    assert.deepEqual(decodeData(next, true).finanAI, next.finanAI);
  }, (next) => { state = next; }, () => today);
  return {
    session,
    get data() { return state; },
    get last() { return state.finanAI.conversations.find(({ id }) => id === state.finanAI.activeId).messages.at(-1); },
    get proposal() { return state.finanAI.proposals[0]; },
    get commits() { return commits; },
    failNext(value) { fail = value; },
    run: (command, date = now, expectedDemo = false) =>
      session.mutate((data) => applyFinanAICommand(data, command, date, today), expectedDemo),
  };
}

const send = (text) => ({ type: "send", text, month: today.slice(0, 7) });
const assisted = (...grants) => ({ type: "permissions", mode: "assisted", grants });
const expense = "Gastei R$ 85,39 no mercado hoje na conta Nubank";

test("consulta negada por padrão, liberada por escopo e removida do histórico ao revogar", async () => {
  const app = setup();
  await app.run(send("Qual é o meu saldo?"));
  assert.match(app.last.text, /Ative o acesso/);
  assert.equal(app.last.card, undefined);
  await app.run({ type: "permissions", mode: "read", grants: ["balance", "delete-transaction", "fictícia"] });
  assert.deepEqual(app.data.finanAI.permissions.grants, ["balance"]);
  await app.run(send("Qual é o meu saldo?"));
  assert.equal(app.last.permission, "balance");
  assert.ok(app.last.card.rows.some((row) => row.cents === 170000));
  await app.run({ type: "permissions", mode: "disabled", grants: [] });
  assert.equal(app.last.card, undefined);
});

test("confirmação explícita e simultânea mantém uma despesa, histórico e reversão consistentes", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  const { id } = app.proposal;
  assert.equal(app.proposal.status, "pending");
  await app.run(send("Sim"));
  assert.equal(app.data.transactions.length, 0);
  await Promise.all([app.run({ type: "confirm", id }), app.run({ type: "confirm", id })]);
  assert.equal(app.data.transactions.length, 1);
  assert.equal(app.data.transactions[0].id, `ai:${id}`);
  assert.equal(app.data.transactions[0].amountCents, 8539);
  assert.equal(app.proposal.status, "executed");
  assert.equal(app.data.finanAI.activity.filter((item) => item.result === "executed").length, 1);
  await app.run({ type: "undo", id });
  assert.equal(app.data.transactions.length, 0);
  assert.equal(app.proposal.status, "reverted");
});

test("esclarecimento usa a conversa, revisão invalida a proposta anterior e cancelamento não grava finanças", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send("Gastei R$ 85 no mercado hoje"));
  const original = app.proposal.id;
  assert.equal(app.proposal.status, "missing");
  await app.run(send("Nubank"));
  assert.equal(app.proposal.draft.accountId, "nubank");
  const filled = app.proposal.id;
  await app.run({ type: "revise", id: filled, fields: { amountCents: 4800 } });
  assert.notEqual(app.proposal.id, filled);
  assert.equal(app.proposal.draft.amountCents, 4800);
  await app.run({ type: "confirm", id: original });
  await app.run({ type: "confirm", id: filled });
  await app.run({ type: "cancel", id: app.proposal.id });
  assert.equal(app.data.transactions.length, 0);
  assert.equal(app.proposal.status, "cancelled");
});

test("expiração, revogação e conflitos geram bloqueio antes da gravação", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  await app.run({ type: "confirm", id: app.proposal.id }, new Date(+now + 16 * 60_000));
  assert.equal(app.proposal.status, "expired");
  await app.run(send(expense));
  const stale = app.proposal.id;
  await app.run(assisted());
  await app.run({ type: "confirm", id: stale });
  assert.equal(app.proposal.status, "cancelled");
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  const proposal = app.proposal;
  await app.session.mutate((data) => ({ ...data, accounts: [{ ...account, name: "Conta renomeada" }] }));
  await app.run({ type: "confirm", id: proposal.id });
  assert.notEqual(app.proposal.id, proposal.id);
  assert.equal(app.data.transactions.length, 0);
  await app.run({ type: "confirm", id: app.proposal.id });
  assert.equal(app.data.transactions.length, 1);
});

test("falha de persistência deixa finanças e proposta no estado confirmado anterior e permite nova tentativa", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  const { id } = app.proposal;
  const commits = app.commits;
  app.failNext(true);
  await assert.rejects(app.run({ type: "confirm", id }), /Falha simulada/);
  assert.equal(app.commits, commits);
  assert.equal(app.proposal.status, "pending");
  assert.equal(app.data.transactions.length, 0);
  app.failNext(false);
  await app.run({ type: "confirm", id });
  assert.equal(app.data.transactions.length, 1);
});

test("correção, exclusão e reversão respeitam escopo e mudanças feitas fora do chat", async () => {
  const app = setup();
  await app.run(assisted("create-transaction", "edit-transaction", "transactions"));
  await app.run(send(expense));
  await app.run({ type: "confirm", id: app.proposal.id });
  await app.run(send("Corrija o valor da despesa mercado para R$ 55,01"));
  const edit = app.proposal.id;
  await app.run({ type: "confirm", id: edit });
  assert.equal(app.data.transactions[0].amountCents, 5501);
  await app.run(send("Exclua a despesa mercado"));
  assert.match(app.last.text, /autorize/);
  await app.run(assisted("edit-transaction", "transactions", "delete-transaction"));
  await app.run(send("Exclua a despesa mercado"));
  assert.equal(app.proposal.risk, 3);
  const deletion = app.proposal.id;
  await app.run({ type: "confirm", id: deletion });
  assert.equal(app.data.transactions.length, 0);
  await app.run({ type: "undo", id: deletion });
  assert.equal(app.data.transactions[0].amountCents, 5501);
  await app.session.mutate((data) => ({ ...data, transactions: [{ ...data.transactions[0], amountCents: 6200 }] }));
  await assert.rejects(app.run({ type: "undo", id: edit }), /mudou depois/);
});

test("backup ignora histórico operacional e o modo de demonstração não altera dados pessoais", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  assert.ok(decodeData(app.data, true).finanAI);
  assert.equal(parseBackup(serializeBackup(app.data)).finanAI, undefined);
  const personal = app.data;
  await app.session.startDemo();
  assert.equal(app.data.finanAI, undefined);
  await assert.rejects(app.run({ type: "confirm", id: personal.finanAI.proposals[0].id }), /ativos mudaram/);
  await app.run(assisted("transactions"), now, true);
  await app.session.exitDemo();
  assert.deepEqual(app.data, personal);
  await app.session.restore(parseBackup(serializeBackup(personal)));
  assert.deepEqual(app.data.finanAI.permissions.grants, []);
  assert.deepEqual(app.data.finanAI.proposals, []);
});

test("entrada sensível e valores fora dos limites não viram propostas executáveis", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await assert.rejects(app.run(send("Meu PIN: 1234")), /Retire senhas/);
  for (const amount of ["-100,00", "10,555", "9.999.999.999,00"]) {
    await app.run(send(`Gastei R$ ${amount} no mercado hoje na conta Nubank`));
    assert.equal(app.data.finanAI.proposals.length, 0);
  }
  assert.equal(app.data.transactions.length, 0);
});

test("repetição em uma nova proposta sinaliza possível duplicidade e exige revisão", async () => {
  const app = setup();
  await app.run(assisted("create-transaction"));
  await app.run(send(expense));
  await app.run({ type: "confirm", id: app.proposal.id });
  await app.run(send(expense));
  assert.equal(app.proposal.duplicate, true);
  assert.equal(app.proposal.status, "pending");
  assert.equal(app.data.transactions.length, 1);
});

test("receita, transferência interna, meta e limite usam os registros financeiros existentes", async () => {
  const app = setup();
  await app.session.mutate((data) => ({ ...data, accounts: [...data.accounts, otherAccount] }));
  await app.run(assisted("create-transaction", "create-goal", "set-budget"));
  await app.run(send("Recebi R$ 100 de freela hoje na conta Nubank"));
  assert.equal(app.proposal.draft.type, "income");
  await app.run({ type: "confirm", id: app.proposal.id });
  assert.equal(app.data.transactions[0].type, "income");
  const count = app.data.finanAI.proposals.length;
  await app.run(send("Transfira R$ 20 entre minhas contas"));
  assert.equal(app.data.finanAI.proposals.length, count);
  await app.run(send("Registre uma transferência interna de R$ 20 da conta Nubank para a conta Inter"));
  assert.equal(app.proposal.status, "pending");
  await app.run({ type: "confirm", id: app.proposal.id });
  assert.equal(app.data.transactions[0].type, "transfer");
  assert.equal(app.data.transactions[0].destinationAccountId, "inter");
  await app.run(send("Quero juntar R$ 1.200 para comprar uma bicicleta"));
  await app.run({ type: "confirm", id: app.proposal.id });
  assert.equal(app.data.goals[0].targetCents, 120000);
  await app.run(send("Defina meu limite mensal em R$ 800"));
  const limit = app.proposal.id;
  await app.run({ type: "confirm", id: limit });
  assert.equal(app.data.settings.monthlyBudgetCents, 80000);
  await app.run({ type: "undo", id: limit });
  assert.equal(app.data.settings.monthlyBudgetCents, 0);
});
