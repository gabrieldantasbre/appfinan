import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeData, emptyData } from "../src/lib/finance.ts";
import { upcomingReminders } from "../src/lib/reminders.ts";

test("lembretes respeitam a antecedência, a recorrência e os vencimentos da Agenda", () => {
  const data = emptyData();
  data.settings.reminders = { appointments: true, payments: true, appointmentMinutes: 30, paymentDays: 1 };
  data.appointments = [
    { id: "timed", title: "Dentista", location: "Consultório", date: "2026-12-28", time: "14:00",
      repeat: "weekly", completedDates: ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"] },
    { id: "untimed", title: "Consulta", location: "", date: "2026-12-29", time: "", repeat: "none", completedDates: [] },
  ];
  const bill = { id: "bill", type: "expense", category: "food", description: "Mercado",
    amountCents: 3500, status: "pending", date: "2026-12-31" };
  const purchase = { ...bill, id: "purchase", cardId: "card", paymentMethod: "credit", invoiceDate: "2027-01-05" };
  data.transactions = [bill, { ...bill, id: "paid", status: "paid" }, purchase, { ...purchase, id: "purchase2" }];

  const now = new Date(2026, 11, 28, 8);
  const reminders = upcomingReminders(data, now);
  assert.deepEqual(reminders.map(({ id, at }) => [id, at]), [
    ["appointment:timed:2026-12-28", new Date(2026, 11, 28, 13, 30).getTime()],
    ["appointment:untimed:2026-12-29", new Date(2026, 11, 29, 9).getTime()],
    ["transaction:bill", new Date(2026, 11, 30, 9).getTime()],
    ["invoice:card:2027-01-05", new Date(2027, 0, 4, 9).getTime()],
  ]);
  assert.ok(!JSON.stringify(reminders).includes("Dentista"));
  const afterFirst = new Date(2026, 11, 28, 13, 45);
  assert.ok(!upcomingReminders(data, afterFirst).some(({ id }) => id === reminders[0].id));
  data.settings.reminders.payments = false;
  assert.equal(upcomingReminders(data, now).length, 2);
});

test("preferências persistidas são validadas e dados antigos começam com lembretes desligados", () => {
  const data = emptyData();
  const { reminders, ...legacySettings } = data.settings;
  assert.deepEqual(decodeData({ ...data, settings: legacySettings }).settings.reminders, reminders);
  data.settings.reminders = { appointments: true, payments: true, appointmentMinutes: 60, paymentDays: 3 };
  assert.deepEqual(decodeData(data).settings.reminders, data.settings.reminders);
  data.settings.reminders.paymentDays = -1;
  assert.throws(() => decodeData(data));
});
