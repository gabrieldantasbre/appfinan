import type { FinanceData, FirstInvoice, LaunchPlan, Transaction } from "../types";
import { isISODate } from "./dates.ts";
import { MAX_CENTS, MAX_OCCURRENCES, transactionMonth } from "./finance.ts";
import { goalProgress, investmentPortfolio } from "./investments.ts";
import { cardUsage } from "./cards.ts";
import { available, dueDate, effectiveBudgets } from "./planning.ts";
import { defaults } from "./preferences.ts";
import { projection } from "./projection.ts";
import { extendSeries } from "./recurring.ts";
import { saveManualTransaction } from "./transactions.ts";

export interface Purchase {
  name: string; amount: number; interest: number; count: number;
  category: string; date: string; accountId: string; cardId?: string;
  firstInvoice?: FirstInvoice;
}

export function simulate(data: FinanceData, p: Purchase, today: string) {
  if (!p.name.trim() || !isISODate(p.date) || p.date < today) throw new Error("Informe o produto e uma data de hoje em diante.");
  if (!Number.isSafeInteger(p.amount) || p.amount <= 0 || !Number.isSafeInteger(p.interest) || p.interest < 0 ||
    p.amount + p.interest > MAX_CENTS) throw new Error("Confira o preço e os juros totais.");
  if (!Number.isInteger(p.count) || p.count < 1 || p.count > MAX_OCCURRENCES || (!p.cardId && p.count > 1))
    throw new Error("Confira o número de parcelas e selecione o cartão.");
  const total = p.amount + p.interest;
  let id = "simulation";
  const ids = new Set(data.transactions.map(t => t.id));
  while (ids.has(id)) id += "_";
  const transaction: Transaction = { id, type:"expense", description:p.name.trim(), category:p.category,
    date:p.date, amountCents:total, accountId:p.accountId, status:p.cardId || p.date > today ? "pending" : "paid",
    ...(p.cardId && { paymentMethod:"credit", cardId:p.cardId }) };
  const plan: LaunchPlan | undefined = p.count > 1
    ? { kind:"installment", count:p.count, interval:"monthly", firstInvoice:p.firstInvoice } : undefined;
  const next = saveManualTransaction(data,transaction,plan,false,today).data;
  const entries = next.transactions.slice(0,p.count);
  const f = available(next,today);
  const last = transactionMonth(entries.at(-1)!);
  const distance = (+last.slice(0,4) - +today.slice(0,4)) * 12 + +last.slice(5,7) - +today.slice(5,7);
  const months = Math.max(12, distance + 1);
  const scenario = months > 15 ? extendSeries(next,last + "-01") : next;
  const projected = projection(scenario,today,months);
  const deficits = projected.filter(m => m.balance < 0).map(m => m.month);
  const s = data.settings;
  const totals = new Map<string,number>();
  const simulated = new Set(entries.map(t => t.id));
  for (const t of scenario.transactions) {
    if (simulated.has(t.id)) continue;
    if (t.type !== "expense") continue;
    const m = transactionMonth(t);
    for (const key of [m,m + ":" + t.category]) totals.set(key,(totals.get(key) ?? 0) + t.amountCents);
    if (p.cardId && t.cardId === p.cardId && t.status === "pending") {
      const key = dueDate(t);
      totals.set(key,(totals.get(key) ?? 0) + t.amountCents);
    }
  }
  const installments = entries.map(t => {
    const m = transactionMonth(t);
    const limit = effectiveBudgets(s.planning ?? defaults,m).find(b => b.category === p.category)?.limit;
    const category = (totals.get(m + ":" + p.category) ?? 0) + t.amountCents;
    const expenses = (totals.get(m) ?? 0) + t.amountCents;
    return { date:dueDate(t), amount:t.amountCents, category, limit, expenses,
      invoice:p.cardId ? (totals.get(dueDate(t)) ?? 0) + t.amountCents : null,
      share:s.monthlySalaryCents ? expenses / s.monthlySalaryCents : null,
      over: Boolean((limit && category > limit) || (s.monthlyBudgetCents && expenses > s.monthlyBudgetCents)) };
  });
  const card = data.cards.find(c => c.id === p.cardId);
  const overCard = card && (cardUsage(data.transactions,today).get(card.id) ?? 0) + total > card.limitCents;
  const included = data.accounts.find(a => a.id === p.accountId)?.includeInTotal;
  const before = available(data,today);
  const { vaultBalances } = investmentPortfolio(data.investments,today);
  const goals = data.goals.filter(g => !g.accountId || data.accounts.some(a => a.id === g.accountId && a.includeInTotal))
    .map(g => ({ target:Math.max(0,g.targetCents - goalProgress(data.investments,vaultBalances,g).savedCents), monthly:g.monthly ?? 0 }));
  const pressure = projected.find((m,i) => {
    const planned = goals.reduce((sum,g) => sum + Math.min(g.target,g.monthly*i),0);
    return planned > 0 && m.balance - f.protectedCents - f.margin < planned;
  });
  const risks = [f.free < 0 && "Déficit até o recebimento", deficits.length && "Saldo mensal negativo",
    overCard && "Ultrapassa o limite disponível hoje"].filter(Boolean);
  const concerns = [pressure && "Saldo insuficiente para aportes planejados em " + pressure.month, installments.some(i => i.over) && "Limite de gastos excedido",
    !included && "Conta fora do saldo geral", !s.monthlySalaryCents && "Salário não informado",
    !s.monthlyBudgetCents && installments.some(i => !i.limit) && "Sem orçamento definido",
    installments.some(i => (i.share ?? 0) >= 1) && "Despesas atingem a renda",
    projected.some(m => m.balance < f.protectedCents + f.margin) && "Reservas ou margem em risco"].filter(Boolean);
  return { transaction, plan, total, installments, deficits, projected, free:f.free, balance:f.balance,
    protectedCents:f.protectedCents, impact:before.free - f.free,
    rating: risks.length ? "Compromete o planejamento" : concerns.length ? "Requer atenção" : "Dentro do orçamento",
    reasons:[...risks,...concerns].join(" · ") || "Há saldo previsto e os limites cadastrados foram respeitados." };
}
