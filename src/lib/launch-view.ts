import type { FinanceData, Transaction } from "../types";
import { localDate, shiftDate } from "./dates.ts";
import { transactionMonth, transactionsForMonth } from "./finance.ts";

export type LaunchPeriod = FinanceData["settings"]["launchPeriod"];
export const firstLaunchDay = "1900-01-01";
export const lastLaunchDay = "2100-12-31";

export function launchDateRange(day: string, period: Exclude<LaunchPeriod, "month">) {
  if (period === "day") return { start: day, end: day };
  const start = shiftDate(day, -((localDate(day).getDay() + 6) % 7));
  // As datas-limite de uma semana podem cair fora do período aceito no app.
  const end = shiftDate(start, 6);
  return { start: start < firstLaunchDay ? firstLaunchDay : start, end: end > lastLaunchDay ? lastLaunchDay : end };
}

export function launchPeriodItems(data: FinanceData, day: string, period: Exclude<LaunchPeriod, "month">, today: string) {
  const { start, end } = launchDateRange(day, period);
  const month = start.slice(0, 7);
  const endMonth = end.slice(0, 7);
  const items = transactionsForMonth(data, month, today);
  if (endMonth !== month) items.push(...transactionsForMonth(data, endMonth, today));
  return items.filter((item) => {
    const date = item.invoiceDate ?? (item.paymentMethod === "credit" ? transactionMonth(item) + "-01" : item.date);
    return date >= start && date <= end;
  });
}

export function shiftLaunchPeriod(day: string, period: Exclude<LaunchPeriod, "month">, direction: -1 | 1) {
  const date = shiftDate(day, direction * (period === "week" ? 7 : 1));
  if (date < firstLaunchDay) return firstLaunchDay;
  return date > lastLaunchDay ? lastLaunchDay : date;
}

export function sortLaunches(items: readonly Transaction[], order: FinanceData["settings"]["launchOrder"]) {
  const direction = order === "asc" ? 1 : -1;
  return [...items].sort((a, b) => direction * (
    (a.invoiceDate ?? a.date).localeCompare(b.invoiceDate ?? b.date) || a.id.localeCompare(b.id)));
}
