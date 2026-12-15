import type { FreeSnapshot, SmartAlert, ReminderPreferences, BudgetAlert, DashboardCard, Planning, SeriesRule, Transaction } from "../types";
import { isISODate } from "./dates.ts";
import type { Category } from "./categories.ts";

export const alertNames:Record<SmartAlert,string> = {
  invoices:"Vencimento de fatura", closing:"Fechamento de fatura", overdue:"Contas atrasadas",
  budget:"Limites de orçamento", goal:"Meta concluída", weekly:"Resumo semanal",
  monthly:"Resumo mensal", expense:"Lembrete diário para lançar despesas", negative:"Previsão de saldo negativo",
};

export function alertOptions(raw:unknown,invalid:()=>Error):Partial<ReminderPreferences> {
  const {smart,hour,signals} = raw as ReminderPreferences;
  if ((hour !== undefined && (!Number.isInteger(hour) || hour < 0 || hour > 23)) ||
    (smart !== undefined && (!Array.isArray(smart) || smart.some(s => typeof s !== "string" || !Object.hasOwn(alertNames,s)) ||
      new Set(smart).size !== smart.length)) ||
    (signals !== undefined && (!Array.isArray(signals) || signals.some(v => !v || typeof v.key !== "string" || v.key.length > 150 ||
      typeof v.date !== "string" || !isISODate(v.date)) || new Set(signals.map(v=>v.key)).size !== signals.length))) throw invalid();
  return { ...(smart && {smart}), ...(hour !== undefined && {hour}), ...(signals && {signals:signals.map(({key,date})=>({key,date}))}) };
}

export function decodeSnapshot(raw: unknown, invalid: () => Error): FreeSnapshot {
  const s = raw as FreeSnapshot;
  if (!s || typeof s.date !== "string" || !isISODate(s.date) || typeof s.until !== "string" ||
    !isISODate(s.until) || s.until <= s.date || !Number.isSafeInteger(s.balance) ||
    [s.bills,s.invoices,s.transfers,s.margin,s.protectedCents].some(n => !Number.isSafeInteger(n) || n < 0) ||
    !Number.isSafeInteger(s.balance-s.bills-s.invoices-s.transfers-s.margin-s.protectedCents)) throw invalid();
  const { date,until,balance,bills,invoices,transfers,margin,protectedCents } = s;
  return { date,until,balance,bills,invoices,transfers,margin,protectedCents };
}

export const titles = {
  balance: "Saldos e movimento", free: "Livre até o salário", due: "Vencimentos e faturas",
  budgets: "Orçamentos", goals: "Metas", recent: "Últimos movimentos", details: "Detalhes do mês",
} satisfies Record<DashboardCard, string>;

export const defaults: Planning = {
  version: 1, referenceDay: 1, margin: 0, budgets: [],
  order: Object.keys(titles) as DashboardCard[], hidden: [],
};

export const frequencies = {
  monthly: "Mensal", fortnightly: "A cada 15 dias", weekly: "Semanal",
  quarterly: "Trimestral", semiannual: "Semestral", yearly: "Anual",
};
export const levels: BudgetAlert[] = [50, 80, 100, 101];

function subset<T>(values: unknown, allowed: T[]): values is T[] {
  return Array.isArray(values) && values.every(v => allowed.includes(v)) && new Set(values).size === values.length;
}

export function decodePlanning(raw: unknown, catalog: Map<string, Category>, invalid: () => Error): Planning {
  const p = raw as Planning;
  if (p?.version !== 1 || !Number.isInteger(p.referenceDay) || p.referenceDay < 1 || p.referenceDay > 31 ||
    !Number.isSafeInteger(p.margin) || p.margin < 0 || p.margin > 99_999_999_999 ||
    !subset(p.order, defaults.order) || p.order.length !== defaults.order.length ||
    !subset(p.hidden, defaults.order) || !Array.isArray(p.budgets)) throw invalid();
  const seen = new Set<string>();
  const budgets = p.budgets.map(b => {
    if (!b || catalog.get(b.category)?.type !== "expense" || typeof b.month !== "string" ||
      !isISODate(b.month + "-01") || !Number.isSafeInteger(b.limit) || b.limit < 0 || b.limit > 99_999_999_999 ||
      typeof b.repeat !== "boolean" || !subset(b.alerts, levels)) throw invalid();
    const key = b.month + b.category;
    if (seen.has(key)) throw invalid();
    seen.add(key);
    return { category: b.category, month: b.month, limit: b.limit, repeat: b.repeat, alerts: b.alerts };
  });
  return { version: 1, margin: p.margin, referenceDay: p.referenceDay, order: p.order, hidden: p.hidden, budgets };
}

export function decodeRules(raw: unknown[], templates: Transaction[], invalid: () => Error): SeriesRule[] {
  const seen = new Set<string>();
  return raw.map((value, index) => {
    const r = value as SeriesRule;
    const template = templates[index];
    if (!r || typeof r.id !== "string" || !r.id.trim() || r.id.length > 80 || seen.has(r.id) ||
      typeof r.interval !== "string" || !Object.hasOwn(frequencies, r.interval) ||
      typeof r.start !== "string" || !isISODate(r.start) || !Number.isInteger(r.next) || r.next < 1 || r.next > 11000 ||
      typeof r.paused !== "boolean" || template.occurrence || template.type === "transfer" || template.source ||
      template.status !== "pending" || template.date !== r.start || template.id !== "rule:" + r.id) throw invalid();
    seen.add(r.id);
    return { id: r.id, interval: r.interval, start: r.start, next: r.next, paused: r.paused, template };
  });
}
