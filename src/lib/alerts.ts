import type { FinanceData, SmartAlert } from "../types";
import { localDate, shiftDate, todayISO } from "./dates.ts";
import { budgetSummary } from "./planning.ts";
import { goalProgress, investmentPortfolio } from "./investments.ts";
import { projection } from "./projection.ts";
import { summarize, transactionsForMonth } from "./finance.ts";

export function activeSignals(data:FinanceData,today:string) {
  const smart = data.settings.reminders.smart ?? [];
  const month = today.slice(0,7);
  const result = new Map<string,SmartAlert>();
  if (smart.includes("goal")) {
    const { vaultBalances } = investmentPortfolio(data.investments,today);
    for (const g of data.goals) if (goalProgress(data.investments,vaultBalances,g).savedCents >= g.targetCents)
      result.set("goal:" + g.id,"goal");
  }
  if (smart.includes("negative")) {
    const negative = projection(data,today,3).find(m => m.balance < 0);
    if (negative) result.set("negative:" + negative.month,"negative");
  }
  if (smart.includes("budget")) {
    for (const b of budgetSummary(data,month)) if (b.alert) result.set("budget:" + month + ":" + b.category + ":" + b.alert,"budget");
    const totals = summarize(transactionsForMonth(data,month,today));
    if (data.settings.monthlyBudgetCents && totals.expense + totals.pendingExpense >= data.settings.monthlyBudgetCents)
      result.set("budget:" + month,"budget");
  }
  return result;
}

export function syncSignals(data:FinanceData,now:Date) {
  const p = data.settings.reminders;
  if (!p.smart?.length && !p.signals?.length) return data;
  const today = todayISO(now);
  const saved = new Map(p.signals?.map(s => [s.key,s.date]));
  const time = localDate(today);
  time.setHours(p.hour ?? 9,0,0,0);
  const next = time > now ? today : shiftDate(today,1);
  const signals = [...activeSignals(data,today).keys()].map(key => ({key,date:saved.get(key) ?? next}));
  if (JSON.stringify(signals) === JSON.stringify(p.signals ?? [])) return data;
  return { ...data, settings:{...data.settings,reminders:{...p,signals}} };
}
