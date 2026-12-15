import type { FinanceData } from "../types";
import { accountBalances, generalBalance } from "./accounts.ts";
import { dateInMonth, shiftMonth } from "./dates.ts";
import { cashEffect, dueDate } from "./planning.ts";
import { investmentAmount, isCashIn } from "./investments.ts";

// O primeiro ponto inclui atrasados. Receitas vencidas sem baixa não financiam a projeção.
export function projection(data: FinanceData, today: string, count: number) {
  const start = today.slice(0, 7);
  const accounts = new Set(data.accounts.filter(a => a.includeInTotal).map(a => a.id));
  let balance = generalBalance(data.accounts, accountBalances(data, today));
  const monthly = new Map<string, number>();
  const salaries = new Set<string>();
  function add(date: string, effect: number) {
    const m = date < today ? start : date.slice(0, 7);
    monthly.set(m, (monthly.get(m) ?? 0) + effect);
  }
  for (const t of data.transactions) {
    if (t.source === "salary") salaries.add(t.date.slice(0,7));
    const date = t.paidOn ?? dueDate(t);
    if (t.status === "paid" && date <= today) continue;
    const effect = cashEffect(t, accounts);
    if (date >= today || effect < 0) add(date, effect);
  }
  for (const op of data.investments.operations) {
    if (op.date > today && accounts.has(op.accountId)) add(op.date, investmentAmount(op) * (isCashIn(op) ? 1 : -1));
  }
  const s = data.settings;
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(start, i);
    const salary = s.salaryAccountId && accounts.has(s.salaryAccountId) && s.salaryStartMonth && month >= s.salaryStartMonth &&
      !salaries.has(month) && dateInMonth(month, s.salaryDay) >= today ? s.monthlySalaryCents : 0;
    const change = (monthly.get(month) ?? 0) + salary;
    balance += change;
    return { month, balance, change };
  });
}
