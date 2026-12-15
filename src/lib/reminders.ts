import type { FinanceData } from "../types";
import { alertNames } from "./preferences.ts";
import { activeSignals } from "./alerts.ts";
import { dueDate } from "./planning.ts";
import { agendaMonth } from "./agenda.ts";
import { dateInMonth, localDate, shiftDate, shiftMonth, todayISO } from "./dates.ts";

export interface Reminder {
  id: string;
  at: number;
  title: string;
  body: string;
}

export function upcomingReminders(data: FinanceData, now: Date): Reminder[] {
  const { appointments, payments, appointmentMinutes, paymentDays } = data.settings.reminders;
  const { smart, hour = 9, signals } = data.settings.reminders;
  if (!appointments && !payments && !smart?.length) return [];

  const today = todayISO(now);
  const end = shiftDate(today, 30);
  const reminders: Reminder[] = [];
  function schedule(id:string, date:string, title:string, body:string) {
    if (date < today || date > end) return;
    const time = localDate(date);
    time.setHours(hour,0,0,0);
    if (time > now) reminders.push({id,at:time.getTime(),title,body});
  }
  const recorded = new Map(signals?.map(s => [s.key,s.date]));
  for (const [id,type] of activeSignals(data,today)) {
    const date = recorded.get(id) ?? (hour > now.getHours() ? today : shiftDate(today,1));
    schedule(id,date,alertNames[type],"Confira a atualização no seu planejamento.");
  }
  if (smart?.includes("overdue")) {
    const days = new Set<string>();
    for (const t of data.transactions) if (t.type === "expense" && t.status === "pending" && (!t.paymentMethod || t.invoiceDate)) {
      const date = shiftDate(dueDate(t),1);
      days.add(date < today ? today : date);
    }
    for (const date of days) schedule("overdue:" + date,date,alertNames.overdue,"Confira os pagamentos em aberto na Agenda.");
  }
  if (smart?.length) for (let date = today; date <= end; date = shiftDate(date,1)) {
    if (smart.includes("expense")) schedule("daily:" + date,date,alertNames.expense,"Registre as despesas do dia no Finan.");
    const week = smart.includes("weekly") && localDate(date).getDay() === 1;
    const month = smart.includes("monthly") && date.endsWith("-01");
    if (week || month) {
      const start = month ? shiftMonth(date.slice(0,7),-1) + "-01" : shiftDate(date,-7);
      const paid = data.transactions.filter(t => t.type !== "transfer" && t.status === "paid" &&
        (t.paidOn ?? dueDate(t)) >= start && (t.paidOn ?? dueDate(t)) < date);
      schedule("summary:" + date,date,month ? alertNames.monthly : alertNames.weekly,
        paid.filter(t => t.type === "income").length + " entradas e " + paid.filter(t => t.type === "expense").length + " despesas registradas. Confira os detalhes.");
    }
  }
  if (smart?.includes("closing")) for (const card of data.cards) {
    for (let i=0;i<=2;i++) {
      const closing = dateInMonth(shiftMonth(today.slice(0,7),i),card.closingDay);
      const dueMonth = shiftMonth(closing.slice(0,7),card.dueDay <= card.closingDay ? 1 : 0);
      if (!data.transactions.some(t => t.cardId === card.id && t.status === "pending" && t.invoiceDate?.startsWith(dueMonth))) continue;
      schedule("closing:" + card.id + ":" + closing,shiftDate(closing,-paymentDays),alertNames.closing,"Fatura em aberto com fechamento em " + closing.split("-").reverse().join("/") + ".");
    }
  }
  for (let month = today.slice(0, 7); month <= end.slice(0, 7); month = shiftMonth(month, 1)) {
    for (const entry of agendaMonth(data, month, today)) {
      if (entry.completed || !entry.date || entry.date < today || entry.date > end) continue;
      const { date, kind } = entry;
      const dateLabel = `${date.slice(8)}/${date.slice(5, 7)}`;
      if (kind === "appointment" && appointments) {
        const time = entry.appointment.time;
        const [hour, minute] = (time || "09:00").split(":").map(Number);
        const event = localDate(date);
        event.setHours(hour, minute, 0, 0);
        const at = event.getTime() - (time ? appointmentMinutes * 60_000 : 0);
        if (at > now.getTime()) reminders.push({
          id: entry.id, at, title: "Compromisso na Agenda",
          body: `Você tem um compromisso em ${dateLabel}${time ? ` às ${time}` : ""}.`,
        });
      }
      if ((payments && kind === "payment") || (kind === "invoice" && (smart?.includes("invoices") ?? payments))) {
        const preferred = localDate(shiftDate(date, -paymentDays));
        preferred.setHours(hour, 0, 0, 0);
        if (preferred <= now && paymentDays) preferred.setDate(preferred.getDate() + paymentDays);
        const at = preferred.getTime();
        if (at > now.getTime()) reminders.push({
          id: entry.id, at, title: kind === "invoice" ? "Vencimento de fatura" : "Vencimento de conta",
          body: `Você tem um pagamento em aberto com vencimento em ${dateLabel}.`,
        });
      }
    }
  }
  return reminders.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)).slice(0, 60);
}
