import type { Appointment, FinanceData, Transaction } from "../types";
import { appointmentOccursOn } from "./appointments.ts";
import { dateInMonth, localDate, shiftDate } from "./dates.ts";
import { transactionsForMonth } from "./finance.ts";

type EntryBase = { id: string; title: string; completed: boolean };
export type AgendaEntry = EntryBase & (
  | { kind: "appointment"; date: string; appointment: Appointment }
  | { kind: "payment" | "income"; date: string | null; amountCents: number; transaction: Transaction }
  | { kind: "invoice"; date: string; amountCents: number; purchases: Transaction[] }
);

export function calendarDays(month: string) {
  const first = `${month}-01`;
  const offset = localDate(first).getDay();
  const lastDay = Number(dateInMonth(month, 31).slice(8));
  const size = 7 * Math.ceil((offset + lastDay) / 7);
  return Array.from({ length: size }, (_, index) => shiftDate(first, index - offset));
}

export function agendaMonth(data: FinanceData, month: string, today: string): AgendaEntry[] {
  const days = calendarDays(month).filter((date) => date.startsWith(month));
  const appointments: AgendaEntry[] = data.appointments.flatMap((appointment) => {
    const completed = new Set(appointment.completedDates);
    return days.filter((date) => appointmentOccursOn(appointment, date)).map((date) => ({
      id: `appointment:${appointment.id}:${date}`, title: appointment.title,
      kind: "appointment", date, appointment, completed: completed.has(date),
    }));
  });
  const entries = [...appointments];
  const invoiceGroups = new Map<string, Transaction[]>();
  const names = new Map(data.cards.map((card) => [card.id, card.name]));
  for (const transaction of transactionsForMonth(data, month, today)) {
    if (transaction.type === "transfer") continue;
    if (transaction.cardId && transaction.invoiceDate) {
      const key = `invoice:${transaction.cardId}:${transaction.invoiceDate}`;
      const group = invoiceGroups.get(key);
      if (group) group.push(transaction);
      else invoiceGroups.set(key, [transaction]);
      continue;
    }
    entries.push({
      id: `transaction:${transaction.id}`, title: transaction.description, transaction,
      kind: transaction.type === "income" ? "income" : "payment",
      date: transaction.paymentMethod === "credit" ? null : transaction.date,
      completed: transaction.status === "paid", amountCents: transaction.amountCents,
    });
  }
  for (const [id, purchases] of invoiceGroups) {
    const pending = purchases.filter((item) => item.status === "pending");
    const completed = pending.length === 0;
    const first = purchases[0];
    entries.push({ id, kind: "invoice", completed, purchases, date: first.invoiceDate!,
      title: `Fatura · ${names.get(first.cardId!) ?? "Cartão"}`,
      amountCents: (completed ? purchases : pending).reduce((sum, item) => sum + item.amountCents, 0),
    });
  }
  return entries.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
    (a.kind === "appointment" ? a.appointment.time : "").localeCompare(b.kind === "appointment" ? b.appointment.time : "") ||
    a.title.localeCompare(b.title, "pt-BR"));
}

export function summarizeAgenda(entries: AgendaEntry[]) {
  const stats = { appointments: 0, payments: 0, income: 0, completed: 0, payCents: 0, incomeCents: 0 };
  for (const entry of entries) {
    if (entry.completed) stats.completed++;
    else if (entry.kind === "appointment") stats.appointments++;
    else if (entry.kind === "income") {
      stats.income++;
      stats.incomeCents += entry.amountCents;
    } else {
      stats.payments++;
      stats.payCents += entry.amountCents;
    }
  }
  return stats;
}

export function groupAgendaEntries(entries: AgendaEntry[]) {
  const groups = new Map<string | null, AgendaEntry[]>();
  for (const entry of entries) {
    const group = groups.get(entry.date);
    if (group) group.push(entry);
    else groups.set(entry.date, [entry]);
  }
  return groups;
}
