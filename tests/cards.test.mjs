import assert from "node:assert/strict";
import { test } from "node:test";
import { cardUsage } from "../src/lib/cards.ts";
import { decodeData, demoData, parseBackup, scheduledTransactions, serializeBackup } from "../src/lib/finance.ts";

const card = {
  id: "travel-card", name: "Viagens", icon: "airplane-outline", limitCents: 250050,
  closingDay: 31, dueDay: 10, paymentAccountId: "demo-inter",
};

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
