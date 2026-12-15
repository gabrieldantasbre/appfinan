import type { Budget, FinanceData, FreeSnapshot, Planning, Transaction } from "../types";
import { accountBalances, generalBalance } from "./accounts.ts";
import { dateInMonth, shiftMonth } from "./dates.ts";
import { transactionMonth } from "./finance.ts";
import { defaults } from "./preferences.ts";
import { investmentAmount, isCashIn } from "./investments.ts";

export function dueDate(t: Transaction) {
  return t.invoiceDate ?? (t.paymentMethod === "credit" ? transactionMonth(t) + "-01" : t.date);
}

export function payday(data: FinanceData, today: string) {
  const s = data.settings;
  const day = s.monthlySalaryCents ? s.salaryDay : s.planning?.referenceDay ?? defaults.referenceDay;
  const month = today.slice(0, 7);
  const next = dateInMonth(month, day) > today ? month : shiftMonth(month, 1);
  return dateInMonth(s.salaryStartMonth && s.salaryStartMonth > next ? s.salaryStartMonth : next, day);
}

export function cashEffect(t: Transaction, accounts: Set<string>) {
  const source = t.accountId && accounts.has(t.accountId) ? t.amountCents : 0;
  const destination = t.destinationAccountId && accounts.has(t.destinationAccountId) ? t.amountCents : 0;
  return t.type === "income" ? source : destination - source;
}

export function available(data: FinanceData, today: string) {
  const until = payday(data, today);
  const days = Math.round((Date.parse(until) - Date.parse(today)) / 86400000);
  const accounts = new Set(data.accounts.filter(a => a.includeInTotal).map(a => a.id));
  const balance = generalBalance(data.accounts, accountBalances(data, today));
  const vaults = new Set(data.investments.vaults.map(v => v.goalId));
  const protectedCents = data.goals.reduce((sum, g) => sum + (g.protect && !vaults.has(g.id) &&
    (!g.accountId || accounts.has(g.accountId)) ? g.savedCents : 0), 0);
  const margin = data.settings.planning?.margin ?? 0;
  let bills = 0, invoices = 0, transfers = 0, overdue = 0, unassigned = 0;
  const entries: Transaction[] = [];
  for (const t of data.transactions) {
    const due = t.paidOn ?? dueDate(t);
    if (due > until || t.type === "income" || (t.status === "paid" && due <= today)) continue;
    if (!t.accountId) { unassigned += t.amountCents; continue; }
    const cost = -cashEffect(t, accounts);
    if (cost <= 0) continue;
    entries.push(t);
    if (t.type === "transfer") transfers += cost;
    else if (t.paymentMethod === "credit") invoices += cost;
    else bills += cost;
    if (due < today) overdue += cost;
  }
  for (const op of data.investments.operations) {
    if (accounts.has(op.accountId) && !isCashIn(op) && op.date > today && op.date <= until) transfers += investmentAmount(op);
  }
  const free = balance - bills - invoices - transfers - protectedCents - margin;
  return { balance, until, days, bills, invoices, transfers, overdue, protectedCents, margin, free, unassigned,
    daily: Math.floor(Math.max(0, free) / days), entries: entries.sort((a,b) => dueDate(a).localeCompare(dueDate(b))) };
}

export function trackFreeChange(before: FinanceData, after: FinanceData, today: string) {
  if (before === after || (before.transactions === after.transactions && before.goals === after.goals &&
    before.accounts === after.accounts && before.investments === after.investments &&
    before.settings.planning?.margin === after.settings.planning?.margin && payday(before,today) === payday(after,today))) return after;
  const previous = available(before,today);
  if (previous.free === available(after,today).free) return after;
  const { until,balance,bills,invoices,transfers,margin,protectedCents } = previous;
  return { ...after, previousFree: { date:today,until,balance,bills,invoices,transfers,margin,protectedCents } };
}

export function explainChange(previous: FreeSnapshot, now: ReturnType<typeof available>) {
  const changes = [
    { label:"Saldo das contas", cents:now.balance - previous.balance },
    { label:"Efeito das contas a pagar", cents:previous.bills - now.bills },
    { label:"Efeito das faturas", cents:previous.invoices - now.invoices },
    { label:"Transferências e aportes", cents:previous.transfers - now.transfers },
    { label:"Reservas protegidas", cents:previous.protectedCents - now.protectedCents },
    { label:"Margem de segurança", cents:previous.margin - now.margin },
  ].filter(r => r.cents !== 0);
  return { changes, total:changes.reduce((sum,r) => sum+r.cents,0) };
}

export function effectiveBudgets(p: Planning, month: string) {
  const map = new Map<string, Budget>();
  for (const b of p.budgets) {
    if (b.month > month || (!b.repeat && b.month !== month)) continue;
    if ((map.get(b.category)?.month ?? "") < b.month) map.set(b.category, b);
  }
  return [...map.values()].filter(b => b.limit > 0);
}

export function replaceBudget(p: Planning, budget: Budget): Planning {
  return { ...p, budgets: [...p.budgets.filter(b => b.month !== budget.month || b.category !== budget.category), budget] };
}

export function copyBudgets(p: Planning, from: string, to: string) {
  const source = effectiveBudgets(p, from);
  if (!source.length) throw new Error("Nenhum limite configurado no mês de origem.");
  return source.reduce((plan,b) => replaceBudget(plan, { ...b, month: to, repeat: false }), p);
}

export function budgetSummary(data: FinanceData, month: string) {
  const totals = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.type !== "expense") continue;
    const key = transactionMonth(t) + t.category;
    totals.set(key, (totals.get(key) ?? 0) + t.amountCents);
  }
  const historyMonths = Array.from({ length: 6 }, (_,i) => shiftMonth(month, -i));
  return effectiveBudgets(data.settings.planning ?? defaults, month).map(b => {
    const history = historyMonths.map(m => ({ month: m, cents: totals.get(m + b.category) ?? 0 }));
    const used = history[0].cents;
    const ratio = used / b.limit;
    const alert = [...b.alerts].sort((a,b) => b-a).find(level => level === 101 ? used > b.limit : used * 100 >= level * b.limit);
    return { ...b, name: data.categories.find(c => c.id === b.category)?.label ?? b.category,
      history, used, remaining: b.limit - used, ratio, alert, change: used - history[1].cents };
  });
}

export function fixedCosts(data: FinanceData, month: string, subscriptionsOnly = false) {
  let monthly = 0, annual = 0;
  const end = shiftMonth(month, 12);
  for (const t of data.transactions) {
    if (t.type !== "expense" || (subscriptionsOnly ? t.category !== "subscriptions" : t.occurrence?.kind !== "fixed")) continue;
    const m = transactionMonth(t);
    if (m === month) monthly += t.amountCents;
    if (m >= month && m < end) annual += t.amountCents;
  }
  return { monthly, annual, share: data.settings.monthlySalaryCents ? monthly / data.settings.monthlySalaryCents : null };
}

export function upcoming(data: FinanceData, start: string, end: string) {
  const groups = new Map<string, { name: string; date: string; cents: number }>();
  for (const t of data.transactions) {
    if (t.type !== "expense" || t.status !== "pending" || (t.paymentMethod && !t.invoiceDate)) continue;
    const date = dueDate(t);
    if (date < start || date > end) continue;
    const key = t.cardId ? "card:" + date + t.cardId : "bill:" + t.id;
    const name = t.cardId ? "Fatura · " + data.cards.find(c => c.id === t.cardId)?.name : t.description;
    groups.set(key, { name, date, cents: (groups.get(key)?.cents ?? 0) + t.amountCents });
  }
  return [...groups.values()].sort((a,b) => a.date.localeCompare(b.date));
}
