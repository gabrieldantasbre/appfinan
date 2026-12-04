import type { Appointment, AppointmentRepeat } from "../types";
import { dateInMonth, isISODate, localDate, shiftDate } from "./dates.ts";

export const repeatOptions = {
  none: "Não repete",
  weekly: "Toda semana",
  monthly: "Todo mês",
  yearly: "Todo ano",
} satisfies Record<AppointmentRepeat, string>;

export function isAppointmentRepeat(value: unknown): value is AppointmentRepeat {
  return typeof value === "string" && Object.hasOwn(repeatOptions, value);
}

export function isAppointmentTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function appointmentOccursOn(appointment: Pick<Appointment, "date" | "repeat">, date: string) {
  if (!isISODate(date) || date < appointment.date) return false;
  if (appointment.repeat === "none") return date === appointment.date;
  if (appointment.repeat === "weekly") {
    return (Date.parse(date) - Date.parse(appointment.date)) % (7 * 86_400_000) === 0;
  }
  if (appointment.repeat === "yearly" && date.slice(5, 7) !== appointment.date.slice(5, 7)) return false;
  return date === dateInMonth(date.slice(0, 7), Number(appointment.date.slice(8)));
}

const weekdays = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

export function nextWeekday(today: string, target: number) {
  return shiftDate(today, (target - localDate(today).getDay() + 7) % 7 || 7);
}

export function parseQuickAppointment(text: string, today: string) {
  const input = text.trim().replace(/\s+/g, " ");
  const match = /^(.*?)\s+(hoje|amanh[ãa]|domingo|segunda(?:-feira)?|ter[çc]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[áa]bado|\d{2}\/\d{2}(?:\/\d{4})?)(?:\s+(?:[àa]s?\s+)?(\d{1,2})(?:[:h](\d{2})|h)?)?$/i.exec(input);
  if (!match) return null;

  const [, title, rawDay, hour, minute = "00"] = match;
  const day = rawDay.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/-feira$/, "");
  const weekday = weekdays.indexOf(day);
  let date: string;
  if (day === "hoje" || day === "amanha") date = shiftDate(today, day === "hoje" ? 0 : 1);
  else if (weekday >= 0) date = nextWeekday(today, weekday);
  else {
    const [dd, mm, year] = day.split("/");
    const currentYear = Number(today.slice(0, 4));
    date = `${year ?? currentYear}-${mm}-${dd}`;
    if (!year && date < today) date = `${currentYear + 1}-${mm}-${dd}`;
  }
  const time = hour ? `${hour.padStart(2, "0")}:${minute}` : "";
  if (!isISODate(date) || (time && !isAppointmentTime(time))) return null;
  return { title, date, time };
}
