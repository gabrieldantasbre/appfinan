import assert from "node:assert/strict";
import { test } from "node:test";
import { accountBalances } from "../src/lib/accounts.ts";
import { agendaMonth, calendarDays, summarizeAgenda } from "../src/lib/agenda.ts";
import { appointmentOccursOn, parseQuickAppointment } from "../src/lib/appointments.ts";
import { decodeData, emptyData, invoiceDueDate, parseBackup, scheduledTransactions, serializeBackup, transactionMonth, withCardInvoice } from "../src/lib/finance.ts";

const account = { id: "bank", name: "Conta", bankId: "inter", icon: "bank", openingBalanceCents: 10000, includeInTotal: true };
const card = { id: "card", name: "Viagem", icon: "card-outline", limitCents: 100000, closingDay: 20, dueDay: 5, paymentAccountId: "bank" };
const purchase = { id: "purchase", type: "expense", category: "food", description: "Mercado",
  status: "pending", amountCents: 3500, date: "2026-11-21", paymentMethod: "credit", accountId: "bank", cardId: card.id };
const appointment = { id: "meeting", title: "Dentista", location: "Consultório", date: "2026-01-31",
  time: "14:00", repeat: "monthly", completedDates: ["2026-02-28"] };

test("o vencimento respeita fechamento, limite dos dias do mês e mudança de ano", () => {
  assert.equal(invoiceDueDate("2026-11-20", card), "2026-12-05");
  assert.equal(invoiceDueDate("2026-11-21", card), "2027-01-05");
  assert.equal(invoiceDueDate("2028-02-20", { closingDay: 20, dueDay: 31 }), "2028-02-29");
  assert.equal(invoiceDueDate("2026-02-28", { closingDay: 31, dueDay: 5 }), "2026-03-05");
});

test("parcelas vinculadas calculam vencimentos individuais e edição sem trocar cartão ou data mantém a fatura", () => {
  const entries = scheduledTransactions(purchase, { kind: "installment", interval: "monthly", count: 3, firstInvoice: "closing" }, "series", card);
  assert.deepEqual(entries.map(transactionMonth), ["2027-01", "2027-02", "2027-03"]);
  assert.equal(withCardInvoice({ ...purchase, amountCents: 5500 }, { ...card, dueDay: 8 }, entries[0]).invoiceDate, "2027-01-05");
  assert.equal(withCardInvoice({ ...purchase, date: "2026-11-22" }, { ...card, dueDay: 8 }, entries[0]).invoiceDate, "2027-01-08");
});

test("a agenda agrupa faturas pelo dia, soma apenas pendências e conserva a compra antiga sem dia", () => {
  const pending = withCardInvoice(purchase, card);
  const paid = { ...pending, id: "paid", amountCents: 1000, status: "paid" };
  const { cardId, ...legacy } = { ...purchase, id: "legacy", date: "2026-12-21", amountCents: 700 };
  const { paymentMethod, ...debt } = { ...legacy, id: "debt", date: "2027-01-05", expenseKind: "personal-debt" };
  const data = { ...emptyData(), accounts: [account], cards: [card], transactions: [pending, paid, legacy, debt] };
  const entries = agendaMonth(data, "2027-01", "2027-01-02");
  const invoice = entries.find((entry) => entry.kind === "invoice");
  assert.equal(invoice.date, "2027-01-05");
  assert.equal(invoice.purchases.length, 2);
  assert.equal(invoice.amountCents, 3500);
  assert.equal(entries.find((entry) => entry.id === "transaction:legacy").date, null);
  assert.equal(summarizeAgenda(entries).payCents, 4900);
  assert.equal(accountBalances(data, "2027-01-04").get(account.id), 10000);
  assert.equal(accountBalances(data, "2027-01-05").get(account.id), 9000);
});

test("calendário e recorrências preservam o dia original em meses e anos curtos", () => {
  assert.deepEqual(calendarDays("2026-11").slice(0, 2), ["2026-11-01", "2026-11-02"]);
  assert.equal(calendarDays("2026-11").at(-1), "2026-12-05");
  assert.ok(appointmentOccursOn(appointment, "2026-02-28"));
  assert.ok(appointmentOccursOn(appointment, "2026-03-31"));
  assert.ok(!appointmentOccursOn(appointment, "2026-03-28"));
  assert.ok(appointmentOccursOn({ date: "2028-02-29", repeat: "yearly" }, "2029-02-28"));
  assert.ok(appointmentOccursOn({ date: "2026-11-26", repeat: "weekly" }, "2026-12-03"));
  const data = { ...emptyData(), appointments: [appointment] };
  assert.equal(agendaMonth(data, "2026-02", "2026-02-03")[0].completed, true);
  assert.equal(agendaMonth(data, "2026-03", "2026-02-03")[0].completed, false);
});

test("o atalho entende datas e horários em português e recusa datas e horas inválidas", () => {
  const today = "2026-11-29";
  assert.deepEqual(parseQuickAppointment("Dentista sexta 14h", today), { title: "Dentista", date: "2026-12-04", time: "14:00" });
  assert.deepEqual(parseQuickAppointment("Reunião amanhã às 9", today), { title: "Reunião", date: "2026-11-30", time: "09:00" });
  assert.deepEqual(parseQuickAppointment("Imposto 05/01", today), { title: "Imposto", date: "2027-01-05", time: "" });
  assert.equal(parseQuickAppointment("Imposto 31/02/2027", today), null);
  assert.equal(parseQuickAppointment("Dentista hoje 25h", today), null);
});

test("backups anteriores abrem sem compromissos e os novos validam ocorrências e vínculos", () => {
  const data = { ...emptyData(), accounts: [account], cards: [card], appointments: [appointment], transactions: [withCardInvoice(purchase, card)] };
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  const { appointments, ...legacy } = emptyData();
  assert.deepEqual(decodeData(legacy).appointments, appointments);
  assert.throws(() => decodeData({ ...data, cards: [] }));
  assert.throws(() => decodeData({ ...data, appointments: [{ ...appointment, completedDates: ["2026-02-27"] }] }));
});
