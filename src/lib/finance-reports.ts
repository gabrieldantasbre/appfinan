import type { FinanceData, Transaction, TransactionStatus } from "../types";
import { accountBalances, generalBalance } from "./accounts.ts";
import { categoryIcons, categoryLabel } from "./categories.ts";
import { dateInMonth, isISODate, shiftMonth } from "./dates.ts";
import { monthLabel, summarize, transactionMonth, transactionsForMonth } from "./finance.ts";
import { analysisShortcuts, type AnalysisShortcut } from "./finan-ai/analysis-shortcuts.ts";
import { normalizeAiText, parseAiIntent, resolveMonth } from "./finan-ai/intent.ts";
import { READ_TOOLS, runReadTool, type ReadChart, type ReadResult } from "./finan-ai/read.ts";
import { containsPrivateCredential } from "./finan-ai/storage.ts";
import { hasAiPermission, type AiPermissions } from "./finan-ai/types.ts";

export type ReportDateBasis = "entry" | "invoice";
export interface ReportFilters {
  categories: string[];
  accounts: string[];
  cards: string[];
  status: TransactionStatus[];
}
export const emptyReportFilters: ReportFilters = { categories: [], accounts: [], cards: [], status: [] };
export const reportGrants = ["reports", "transactions", "balance", "accounts", "cards", "invoices", "budget", "categories"];
export type ReportPreset = "monthly" | "year" | "years" | "fixed" | "invoices" | AnalysisShortcut;
export type ReportRequest = { preset: ReportPreset } | { question: string };
type ReportBar = ReadChart["bars"][number];
export type ReportAnswer = ReadResult & { missingAccess?: boolean };

export function categoryReport(data: FinanceData, month: string, today: string, basis: ReportDateBasis, filters: ReportFilters) {
  let items = transactionsForMonth(data, month, today);
  if (basis === "entry") {
    // Projected salary belongs to this month even when it is not in the ledger yet.
    const projectedSalary = items.find((item) => item.source === "salary");
    items = data.transactions.filter((item) => item.date.startsWith(month));
    if (projectedSalary && !items.some(({ id }) => id === projectedSalary.id)) items.push(projectedSalary);
  }
  const categories = new Set(filters.categories);
  const accounts = new Set(filters.accounts);
  const cards = new Set(filters.cards);
  const status = new Set(filters.status);
  return summarizeCategories(data, items.filter((item) => (
    (!categories.size || categories.has(item.category)) &&
    (!status.size || status.has(item.status)) &&
    ((!accounts.size && !cards.size) || accounts.has(item.accountId ?? "") || (item.cardId && cards.has(item.cardId)))
  )));
}

function summarizeCategories(data: FinanceData, items: readonly Transaction[]) {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (item.type === "transfer") continue;
    totals.set(item.category, (totals.get(item.category) ?? 0) + item.amountCents);
  }
  const groups = data.categories.flatMap((category) => {
    const total = totals.get(category.id);
    return total ? [{ ...category, label: categoryLabel(category, data.categories),
      color: categoryIcons[category.icon].color, total }] : [];
  }).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt-BR"));
  return { expenses: groups.filter(({ type }) => type === "expense"), income: groups.filter(({ type }) => type === "income") };
}

function missingAccess(): ReportAnswer {
  return { title: "Autorize o acesso do Modo IA", text: "A análise precisa acessar os registros correspondentes do Finan.", missingAccess: true };
}

function chartRows(rows: ReadResult["rows"], title: string, tone: ReportBar["tone"]): ReportAnswer["chart"] {
  const bars = (rows ?? []).flatMap<ReportBar>(({ label, cents }) => cents === undefined ? []
    : [{ label, cents, tone: cents < 0 ? "red" : tone }]);
  return bars.some(({ cents }) => cents !== 0) ? { title, bars } : undefined;
}

function topExpenses(expenses: ReturnType<typeof summarizeCategories>["expenses"]) {
  return expenses.slice(0, 6).map(({ label, total }) => ({ label, cents: total }));
}

function categoryAnswer(data: FinanceData, items: Transaction[], title: string, text: string): ReportAnswer {
  const expenses = summarizeCategories(data, items).expenses;
  if (!expenses.length) return { title, text: "Nenhuma despesa registrada para essa consulta." };
  const total = expenses.reduce((sum, item) => sum + item.total, 0);
  const top = topExpenses(expenses);
  return { title, text: `${text} A maior categoria foi ${expenses[0].label}.`,
    rows: [{ label: "Total de despesas", cents: total }, ...top],
    chart: chartRows(top, "Categorias com maiores despesas", "red") };
}

function yearlyAnswer(data: FinanceData, today: string, month: string, previousYear?: string): ReportAnswer {
  const year = month.slice(0, 4);
  const activeMonth = today.slice(0, 7);
  if (year > activeMonth.slice(0, 4))
    return { title: "Análise anual", text: "Selecione o ano atual ou um ano anterior para analisar lançamentos realizados." };
  const lastMonth = month > activeMonth ? activeMonth : month;
  const months = Number(lastMonth.slice(5));
  const currentDate = lastMonth === activeMonth ? Number(today.slice(8)) : 31;
  const endMonth = monthLabel(lastMonth).split(" de ")[0];
  const byMonth = new Map<string, { label: string; income: number; expense: number }>();
  function calendar(targetYear: string) {
    return Array.from({ length: months }, (_, index) => {
      const key = `${targetYear}-${String(index + 1).padStart(2, "0")}`;
      const bucket = { label: monthLabel(key), income: 0, expense: 0 };
      byMonth.set(key, bucket);
      return bucket;
    });
  }
  const entries = calendar(year);
  const previousEntries = previousYear ? calendar(previousYear) : [];
  for (const item of data.transactions) {
    if (item.status !== "paid" || item.type === "transfer") continue;
    const key = transactionMonth(item);
    const bucket = byMonth.get(key);
    if (!bucket) continue;
    const date = item.invoiceDate ?? (item.paymentMethod === "credit" ? key + "-01" : item.date);
    if (date > today || (Number(key.slice(5)) === months && Number(date.slice(8)) > currentDate)) continue;
    bucket[item.type] += item.amountCents;
  }
  const totals = (entries: ReturnType<typeof calendar>) => entries.reduce((sum, entry) => ({
    income: sum.income + entry.income, expense: sum.expense + entry.expense,
  }), { income: 0, expense: 0 });
  const current = totals(entries);
  const period = `De janeiro a ${endMonth}${currentDate !== 31 ? `, até o dia ${currentDate} no último mês` : ""}. Considerei receitas recebidas e despesas pagas.`;
  if (previousYear) {
    const previous = totals(previousEntries);
    const delta = current.expense - previous.expense;
    const change = delta > 0 ? "As despesas aumentaram." : delta < 0 ? "As despesas diminuíram." : "O total de despesas ficou igual.";
    const rows = [
      { label: `Receitas de ${previousYear}`, cents: previous.income }, { label: `Receitas de ${year}`, cents: current.income },
      { label: `Despesas de ${previousYear}`, cents: previous.expense }, { label: `Despesas de ${year}`, cents: current.expense },
      { label: "Variação das despesas", cents: delta },
    ];
    return { title: `${previousYear} × ${year}`, text: `${period} ${change}`, rows,
      chart: chartRows(rows.slice(0, 4), "Totais realizados por ano", "purple") };
  }
  return { title: `Meu ano em ${year}`, text: period,
    rows: [{ label: "Receitas recebidas", cents: current.income }, { label: "Despesas pagas", cents: current.expense },
      { label: "Resultado realizado", cents: current.income - current.expense }],
    chart: chartRows(entries.map(({ label, expense }) => ({ label, cents: expense })), "Despesas pagas por mês", "red") };
}

function invoiceAnswer(data: FinanceData, month: string): ReportAnswer {
  const months = [month, shiftMonth(month, 1), shiftMonth(month, 2), shiftMonth(month, 3)]
    .filter((key) => isISODate(`${key}-01`));
  const totals = new Map(months.map((key) => [key, 0]));
  const cards = new Map<string, number>();
  for (const item of data.transactions) {
    if (item.type !== "expense" || item.paymentMethod !== "credit" || item.status !== "pending") continue;
    const key = transactionMonth(item);
    if (!totals.has(key)) continue;
    totals.set(key, totals.get(key)! + item.amountCents);
    if (key === month) cards.set(item.cardId ?? "", (cards.get(item.cardId ?? "") ?? 0) + item.amountCents);
  }
  const rows = months.map((key) => ({ label: monthLabel(key), cents: totals.get(key)! }));
  const names = new Map(data.cards.map((card) => [card.id, card.name]));
  return { title: "Fatura e parcelas", text: "Valores em aberto no mês selecionado e nos próximos três meses. O detalhamento por cartão se refere ao mês selecionado.",
    rows: [...rows, ...[...cards].map(([id, cents]) => ({ label: `${names.get(id) ?? "Sem cartão vinculado"} · mês selecionado`, cents }))],
    chart: chartRows(rows, "Compromissos de cartão por mês", "purple") };
}

export function answerReport(data: FinanceData, permissions: AiPermissions, request: ReportRequest, selectedMonth: string, today: string): ReportAnswer {
  const question = "question" in request ? request.question.trim() : "";
  if (question && containsPrivateCredential(question)) return { title: "Revise a pergunta", text: "Retire senhas, códigos e números completos de cartão." };
  const explicit = question ? resolveMonth(question, today) : undefined;
  const month = explicit ?? selectedMonth;
  if (explicit === null || !isISODate(`${month}-01`)) return { title: "Período inválido", text: "Escolha um mês e ano válidos." };
  if (!hasAiPermission(permissions, "reports")) return missingAccess();
  const can = (...scopes: string[]) => scopes.every((scope) => hasAiPermission(permissions, scope));
  const text = normalizeAiText(question);
  // Perguntas operacionais nunca são encaminhadas para o fluxo que prepara alterações.
  const intent = question ? parseAiIntent(question, today) : undefined;
  const readable = !intent || intent.kind === "read" || intent.kind === "unsupported" || intent.kind === "education";
  if (!readable) return { title: "Pergunte sobre seus números", text: "Neste modo, experimente perguntas como “Onde estou gastando mais?” ou “Quanto tenho em faturas?”. Para outros pedidos, abra o Assistente." };

  const namedYears = /\b(\d{4})\s*(?:x|×|versus|com)\s*(\d{4})\b/.exec(text);
  if (namedYears) {
    if (!can("transactions")) return missingAccess();
    const [first, last] = namedYears.slice(1).sort();
    const alignedMonth = last + month.slice(4);
    if (first === last || !isISODate(`${first}-01-01`) || !isISODate(`${alignedMonth}-01`))
      return { title: "Escolha dois anos", text: "Informe anos diferentes entre 1900 e 2100." };
    return yearlyAnswer(data, today, alignedMonth, first);
  }
  const analysis = analysisShortcuts.find(({ id }) => "preset" in request ? request.preset === id
    : intent?.kind === "read" && intent.tool === id);
  if (analysis) {
    if (!can(READ_TOOLS[analysis.id].permission)) return missingAccess();
    const analysisMonth = intent?.kind === "read" ? intent.month ?? month : month;
    return runReadTool({ kind: "read", tool: analysis.id, month: analysisMonth }, { data, today, month });
  }
  const preset = "preset" in request ? request.preset
    : /\b(?:raio[- ]x|resumo mensal|relatorio mensal)\b/.test(text) ? "monthly"
    : /\b(?:meu ano|resumo do ano)\b/.test(text) ? "year"
    : /\b(?:comparar anos|compare os anos|ano anterior)\b/.test(text) ? "years"
    : /\b(?:despesas|gastos) fix[oa]s\b/.test(text) ? "fixed"
    : /\b(?:faturas? e parcelas|proximos tres meses.*cartao|parcelas em aberto)\b/.test(text) ? "invoices" : undefined;
  if (preset === "year" || preset === "years") {
    if (!can("transactions")) return missingAccess();
    const previous = String(Number(month.slice(0, 4)) - 1);
    if (preset === "years" && !isISODate(`${previous}-01-01`))
      return { title: "Comparação anual", text: "Selecione um período com um ano anterior disponível." };
    return yearlyAnswer(data, today, month, preset === "years" ? previous : undefined);
  }
  if (preset === "invoices") return can("invoices") ? invoiceAnswer(data, month) : missingAccess();
  if (preset === "fixed") {
    if (!can("transactions")) return missingAccess();
    const items = transactionsForMonth(data, month, today).filter((item) => item.occurrence?.kind === "fixed");
    return categoryAnswer(data, items, "Despesas fixas", `Despesas pagas e pendentes marcadas como recorrentes em ${monthLabel(month)}.`);
  }
  if (preset === "monthly") {
    if (!can("transactions")) return missingAccess();
    const items = transactionsForMonth(data, month, today);
    const totals = summarize(items);
    const comparison = runReadTool({ kind: "read", tool: "compare_periods", month }, { data, today, month });
    const rows = [
      { label: "Receitas recebidas", cents: totals.income }, { label: "Despesas pagas", cents: totals.expense },
      { label: "Despesas pendentes", cents: totals.pendingExpense }, { label: "Resultado previsto", cents: totals.projected },
    ];
    if (can("balance", "accounts") && data.accounts.length && month <= today.slice(0, 7)) {
      const date = month === today.slice(0, 7) ? today : dateInMonth(month, 31);
      rows.push({ label: "Saldo das contas incluídas no total", cents: generalBalance(data.accounts, accountBalances(data, date)) });
    }
    if (can("invoices")) rows.push({ label: "Faturas em aberto no mês", cents: sumCreditPending(items) });
    const change = comparison.rows?.at(-1)?.cents;
    if (change !== undefined) rows.push({ label: "Variação das despesas pagas", cents: change });
    const trend = change === undefined ? "" : change > 0 ? " As despesas pagas aumentaram." :
      change < 0 ? " As despesas pagas diminuíram." : " O total pago em despesas ficou igual.";
    const chart = chartRows(topExpenses(summarizeCategories(data, items).expenses), "Categorias com maiores despesas", "red");
    return { title: `Raio-X de ${monthLabel(month)}`, text: comparison.text + trend, rows, chart };
  }
  if (/\b(?:ultima fatura|fatura anterior)\b/.test(text)) {
    if (!can("invoices", "transactions")) return missingAccess();
    const end = month >= today.slice(0, 7) ? today : dateInMonth(month, 31);
    const previous = data.transactions.filter((item) => item.type === "expense" && item.paymentMethod === "credit" &&
      (item.invoiceDate ?? transactionMonth(item) + "-01") <= end);
    const latest = previous.reduce((last, item) => transactionMonth(item) > last ? transactionMonth(item) : last, "");
    if (!latest) return { title: "Última fatura", text: "Nenhuma compra de cartão com fatura anterior à data selecionada." };
    return categoryAnswer(data, previous.filter((item) => transactionMonth(item) === latest),
      `Despesas de cartão · ${monthLabel(latest)}`, "Agrupei as compras dos cartões no último mês de fatura encontrado.");
  }
  if (/\b(?:gastando|gastei mais|maiores gastos|mais pesou)\b/.test(text) ||
      (intent?.kind === "read" && intent.tool === "analyze_expenses")) {
    if (!can("transactions")) return missingAccess();
    return categoryAnswer(data, transactionsForMonth(data, month, today), `Despesas de ${monthLabel(month)}`,
      "Considerei despesas pagas e pendentes, com compras no cartão no mês da fatura.");
  }
  const read = /\blimites? de gastos\b/.test(text) ? { kind: "read", tool: "get_budgets" } as const : intent;
  if (read?.kind !== "read") return { title: "Pergunta ainda sem análise", text: "Experimente pedir gastos por categoria, saldo de uma conta, faturas ou comparação entre meses." };
  if (!can(READ_TOOLS[read.tool].permission)) return missingAccess();
  const result = runReadTool({ ...read, month }, { data, today, month });
  return { ...result, chart: chartRows(result.rows?.slice(0, 8), "Valores da análise", "green") };
}

function sumCreditPending(items: readonly Transaction[]) {
  return items.reduce((sum, item) => sum + (item.type === "expense" && item.paymentMethod === "credit" &&
    item.status === "pending" ? item.amountCents : 0), 0);
}
