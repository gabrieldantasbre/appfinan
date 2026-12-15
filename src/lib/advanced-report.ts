import type { FinanceData } from "../types";
import type { AiCard } from "./finan-ai/types.ts";
import { accountBalances } from "./accounts.ts";
import { dateInMonth, shiftDate, shiftMonth } from "./dates.ts";
import { categoryTotals, currency, displayDate, summarize } from "./finance.ts";
import { contributions } from "./goals.ts";
import { investmentPortfolio } from "./investments.ts";
import { launchDateRange } from "./launch-view.ts";
import { dueDate } from "./planning.ts";
import { projection } from "./projection.ts";

export function periodRange(mode: string, month: string, today: string) {
  const day = today.startsWith(month) ? today : month + "-01";
  if (mode === "week") return launchDateRange(day,"week");
  const length = Number(mode) || 1;
  const start = shiftMonth(month, -((Number(month.slice(5)) - 1) % length));
  return { start:start + "-01", end:dateInMonth(shiftMonth(start,length-1),31) };
}

function wealth(data: FinanceData, date:string) {
  const portfolio = investmentPortfolio(data.investments,date);
  return [...accountBalances(data,date).values()].reduce((a,b) => a + b,0) + portfolio.stocksCents + portfolio.vaultsCents;
}

export const assumptions = "Realizado pela data de baixa ou vencimento, até hoje. Patrimônio inclui todas as contas e investimentos pelo custo ou pela cotação disponível. Projeção do saldo geral a partir de hoje com atrasados a pagar, parcelas, transferências, fixas e entradas programadas vinculadas. Sem ganhos hipotéticos, receitas vencidas ou novos gastos.";

export function advancedReport(data: FinanceData, start: string, end: string, today: string, horizon: number): AiCard {
  const items = data.transactions.filter(t => {
    const date = t.paidOn ?? dueDate(t);
    return t.status === "paid" && date >= start && date <= end && date <= today && t.type !== "transfer";
  });
  const { income, expense, balance } = summarize(items);
  const fixed = items.reduce((s,t) => s + (t.type === "expense" && t.occurrence?.kind === "fixed" ? t.amountCents : 0),0);
  const rows: NonNullable<AiCard["rows"]> = [];
  const rate = (amount:number, base:number) => base ? (100 * amount / base).toFixed(1).replace(".",",") + "%" : "Sem receita";
  if (start <= today) {
    rows.push({label:"Patrimônio inicial",cents:wealth(data,shiftDate(start,-1))},
      {label:"Patrimônio final",cents:wealth(data,end > today ? today : end)});
  }
  rows.push({label:"Receitas realizadas",cents:income},{label:"Despesas realizadas",cents:expense},
    {label:"Economia no período",value:rate(balance,income)},{label:"Renda comprometida",value:rate(expense,income)},
    {label:"Fixas",cents:fixed},{label:"Variáveis",cents:expense-fixed});
  for (const c of categoryTotals(items,data.categories)) rows.push({ label:"Categoria · " + c.label,cents:c.total });
  const accounts = new Map<string,number>();
  const monthly = new Map<string,{income:number; expenses:number; invoices:number}>();
  for (const t of items) {
    const key = (t.paidOn ?? dueDate(t)).slice(0,7);
    const m = monthly.get(key) ?? { income:0, expenses:0, invoices:0 };
    if (t.type === "income") m.income += t.amountCents;
    else {
      m.expenses += t.amountCents;
      if (t.paymentMethod === "credit") m.invoices += t.amountCents;
      accounts.set(t.accountId ?? "",(accounts.get(t.accountId ?? "") ?? 0)+t.amountCents);
    }
    monthly.set(key,m);
  }
  for (const [id,cents] of accounts) rows.push({label:"Conta · " + (data.accounts.find(a => a.id === id)?.name ?? "Sem vínculo"),cents});
  for (const [m,v] of [...monthly].sort(([a],[b]) => a.localeCompare(b))) {
    rows.push({label:m + " · economia",value:rate(v.income - v.expenses,v.income)},{label:m + " · faturas pagas",cents:v.invoices});
  }
  for (const goal of data.goals) {
    const history = contributions(goal,data.investments,today);
    const delta = history.reduce((sum,h) => sum + (h.date >= start && h.date <= end ? h.delta : 0),0);
    rows.push(history.length ? {label:"Variação · " + goal.name,cents:delta} : {label:goal.name,value:"Sem histórico"});
  }
  for (const m of projection(data,today,horizon)) rows.push({label:"Projetado · " + m.month,cents:m.balance});
  return { title:displayDate(start) + " a " + displayDate(end), text:assumptions, rows };
}

function escape(value:string) {
  return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

export function reportHtml(report: AiCard) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  body{font:14px sans-serif;color:#171b18;padding:4%}h1{color:#17643e}table{width:100%;border-collapse:collapse}
  td{padding:9px;border-bottom:1px solid #dee6e0}td:last-child{text-align:right}tr{break-inside:avoid}p{line-height:1.5}
  </style></head><body><h1>Finan · ${escape(report.title)}</h1><p>${escape(report.text)}</p><table>${
    report.rows?.map(r => "<tr><td>" + escape(r.label) + "</td><td>" +
      escape(r.cents === undefined ? r.value ?? "" : currency(r.cents)) + "</td></tr>").join("") ?? ""
  }</table></body></html>`;
}
