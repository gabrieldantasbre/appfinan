import type { FinanceData } from "../types";
import { agendaMonth } from "./agenda.ts";
import { localDate, shiftDate, shiftMonth, todayISO } from "./dates.ts";

export interface Reminder {
  id: string;
  at: number;
  title: string;
  body: string;
}

export function upcomingReminders(data: FinanceData, now: Date): Reminder[] {
  const { appointments, payments, appointmentMinutes, paymentDays } = data.settings.reminders;
  if (!appointments && !payments) return [];

  const today = todayISO(now);
  const end = shiftDate(today, 30);
  const reminders: Reminder[] = [];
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
      if (payments && (kind === "payment" || kind === "invoice")) {
        const preferred = localDate(shiftDate(date, -paymentDays));
        preferred.setHours(9, 0, 0, 0);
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
