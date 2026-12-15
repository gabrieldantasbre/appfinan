import type { FinanceData, Transaction } from "../../types";
import { accountBalances, filterLaunches, generalBalance, getBank } from "../accounts.ts";
import { categoryLabel, isCategoryArchived } from "../categories.ts";
import { dateInMonth, isISODate, shiftDate, shiftMonth } from "../dates.ts";
import { MAX_CENTS, MAX_OCCURRENCES, installmentAmount, categoryTotals, displayDate, monthLabel, summarize, transactionsForMonth } from "../finance.ts";
import { goalProgress, investmentPortfolio } from "../investments.ts";
import { normalizeAiText, type AiIntent } from "./intent.ts";
import type { AiCard } from "./types.ts";

export const READ_TOOLS = {
  get_balance: { label: "Saldos registrados", permission: "balance" },
  get_accounts: { label: "Contas", permission: "accounts" },
  get_transactions: { label: "Lançamentos", permission: "transactions" },
  search_transactions: { label: "Busca de lançamentos", permission: "transactions" },
  get_credit_cards: { label: "Cartões", permission: "cards" },
  get_invoices: { label: "Faturas", permission: "invoices" },
  get_categories: { label: "Categorias", permission: "categories" },
  get_goals: { label: "Progresso das metas", permission: "goals" },
  get_budgets: { label: "Limite mensal", permission: "budget" },
  get_investments: { label: "Investimentos cadastrados", permission: "investments" },
  analyze_expenses: { label: "Análise de despesas", permission: "transactions" },
  analyze_income: { label: "Análise de receitas", permission: "transactions" },
  analyze_cash_flow: { label: "Fluxo de caixa", permission: "transactions" },
  compare_periods: { label: "Comparação mensal", permission: "transactions" },
  forecast_balance: { label: "Projeção do resultado mensal", permission: "transactions" },
  generate_report: { label: "Relatório mensal", permission: "reports" },
  get_upcoming: { label: "Próximas contas", permission: "transactions" },
  overdue_expenses: { label: "Contas vencidas", permission: "transactions" },
  spending_changes: { label: "Variação dos gastos", permission: "transactions" },
  cash_flow_projection: { label: "Projeção de 3 meses", permission: "transactions" },
  simulate_purchase: { label: "Simulação de compra", permission: "transactions" },
} as const;

export type ReadTool = keyof typeof READ_TOOLS;
export type ReadPermission = (typeof READ_TOOLS)[ReadTool]["permission"];
type ReadIntent = Extract<AiIntent, { kind: "read" }>;
type InvestmentSimulation = Extract<AiIntent, { kind: "simulation" }>;
type ReadContext = { data: FinanceData; today: string; month: string };

export type ReadRow = { label: string; value?: string; cents?: number };
export type ReadChart = { title: string; bars: { label: string; cents: number; tone: "green" | "red" | "purple" }[] };
export type ReadResult = AiCard & { chart?: ReadChart; contextMonth?: string };

const MAX_ROWS = 10;

export function runInvestmentSimulation(intent: InvestmentSimulation): ReadResult {
  const { principalCents, rateBps, periods, interval, simple } = intent;
  const title = simple ? "Simulação de juros simples" : "Simulação de juros compostos";
  const maxPeriods = interval === "year" ? 20 : 240;
  if (!Number.isSafeInteger(principalCents) || principalCents < 1 || principalCents > MAX_CENTS ||
    !Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000 ||
    !Number.isInteger(periods) || periods < 1 || periods > maxPeriods) {
    return { title, text: "Revise o valor inicial, a taxa e o prazo informados para a simulação." };
  }

  const base = 10000n;
  const rate = BigInt(rateBps);
  const duration = BigInt(periods);
  const numerator = BigInt(principalCents) * (simple ? base + rate * duration : (base + rate) ** duration);
  const denominator = simple ? base : base ** duration;
  const rounded = (numerator + denominator / 2n) / denominator;
  if (rounded > BigInt(MAX_CENTS)) {
    return { title, text: "O resultado ultrapassa o valor máximo exibido no Finan. Experimente uma taxa ou um prazo menor." };
  }
  const finalCents = Number(rounded);
  const rateText = (rateBps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const periodLabel = interval === "month" ? periods === 1 ? "mês" : "meses" : periods === 1 ? "ano" : "anos";
  return {
    title,
    text: `Cenário hipotético com taxa constante de ${rateText}% ao ${interval === "month" ? "mês" : "ano"} por ${periods} ${periodLabel}. O cálculo arredonda o resultado final para centavos e desconsidera impostos, inflação, taxas e novos aportes.`,
    rows: [
      { label: "Valor inicial informado", cents: principalCents },
      { label: "Rendimento bruto simulado", cents: finalCents - principalCents },
      { label: "Valor final hipotético", cents: finalCents },
    ],
  };
}

function transactionRows(items: Transaction[]) {
  return items.slice(0, MAX_ROWS).map((item) => ({
    label: `${item.description} · ${displayDate(item.invoiceDate ?? item.date)}${item.status === "pending" ? " · pendente" : ""}`,
    cents: item.amountCents,
  }));
}

function balanceResult(data: FinanceData, today: string, month: string | undefined, query?: string): Omit<ReadResult, "title"> {
  if (!data.accounts.length) return { text: "Cadastre uma conta para acompanhar o saldo registrado no Finan." };
  if (month && month > today.slice(0, 7)) {
    return { text: "O saldo registrado está disponível até hoje. Posso projetar o resultado dos lançamentos para um mês futuro." };
  }
  const date = month && month < today.slice(0, 7) ? dateInMonth(month, 31) : today;
  const balances = accountBalances(data, date);
  const source = `Calculado até ${displayDate(date)} com os saldos iniciais e as movimentações realizadas no Finan.`;
  if (query) {
    const key = normalizeAiText(query);
    const exact = data.accounts.filter((account) => normalizeAiText(account.name) === key);
    const matches = exact.length ? exact : data.accounts.filter((account) => normalizeAiText(account.name).includes(key)
      || normalizeAiText(getBank(account.bankId).name) === key);
    if (!matches.length) return { text: "Não encontrei essa conta. Confira o nome exibido em Contas." };
    if (matches.length > 1) return { text: "Encontrei mais de uma conta. Diga o nome completo da conta que você quer consultar.",
      rows: matches.slice(0, MAX_ROWS).map((account) => ({ label: account.name })) };
    const cents = balances.get(matches[0].id) ?? 0;
    return { text: source, summary:{before:"O saldo dessa conta é de ",cents,after:"."}, rows: [{ label: matches[0].name, cents }] };
  }
  if (!data.accounts.some((account) => account.includeInTotal)) {
    return { text: "Nenhuma conta está incluída no saldo geral. Você pode consultar uma conta pelo nome." };
  }
  const cents = generalBalance(data.accounts, balances);
  return { text: `${source} Considera as contas incluídas no saldo geral.`,
    summary:{before:"Somando as contas incluídas, seu saldo é de ",cents,after:"."},
    rows: [{ label: "Saldo geral registrado", cents }] };
}

function invoicesResult(data: FinanceData, today: string, month: string, next: boolean, details = false): Omit<ReadResult, "title"> {
  const names = new Map(data.cards.map((card) => [card.id, card.name]));
  const grouped = new Map<string, { date: string; name: string; pending: number; paid: number }>();
  for (const item of data.transactions) {
    if (item.type !== "expense" || !item.cardId || !item.invoiceDate) continue;
    if (next ? item.invoiceDate < today || item.status !== "pending" : !item.invoiceDate.startsWith(month)) continue;
    const key = `${item.cardId}:${item.invoiceDate}`;
    const group = grouped.get(key) ?? { date: item.invoiceDate, name: names.get(item.cardId) ?? "Cartão", pending: 0, paid: 0 };
    if (item.status === "paid") group.paid += item.amountCents;
    else group.pending += item.amountCents;
    grouped.set(key, group);
  }
  let invoices = [...grouped.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (next && invoices.length) invoices = invoices.filter((invoice) => invoice.date === invoices[0].date);
  if (!invoices.length) return { text: next ? "Não há fatura pendente com vencimento de hoje em diante nos lançamentos cadastrados."
    : "Não encontrei faturas com vencimento em " + monthLabel(month) + "." };

  const pending = invoices.reduce((sum,i) => sum+i.pending,0);
  const contextMonth = invoices[0].date.slice(0,7);
  if (details) {
    const items = data.transactions.filter(t => t.type === "expense" && t.cardId && t.invoiceDate &&
      (next ? t.invoiceDate === invoices[0].date && t.status === "pending" : t.invoiceDate.startsWith(month)))
      .sort((a,b) => b.amountCents-a.amountCents);
    return {contextMonth,text:"Separei as compras por valor. As datas são os vencimentos das faturas." +
      (items.length > MAX_ROWS ? " Mostro as dez maiores aqui." : ""),
      rows:items.slice(0,MAX_ROWS).map(t => ({
        label:[t.description,t.occurrence?.kind === "installment" && t.occurrence.number + "/" + t.occurrence.count,
          names.get(t.cardId!),displayDate(t.invoiceDate!),t.status === "pending" ? "a pagar" : "paga"].filter(Boolean).join(" · "),
        cents:t.amountCents,
      }))};
  }
  return {
    contextMonth,
    summary:pending ? {before:"Ainda falta pagar ",cents:pending,after:next ? " no próximo vencimento." : " nas faturas de " + monthLabel(month) + "."}
      : {before:"Você já pagou ",cents:invoices.reduce((sum,i) => sum+i.paid,0),after:" e não há pendências nessas faturas."},
    text: next ? "As próximas faturas abaixo mostram o que está pendente no vencimento mais próximo registrado no Finan."
      : `Faturas com vencimento em ${monthLabel(month)}. Quando há compras pendentes, o valor exibido é o que falta pagar.`,
    rows: invoices.slice(0, MAX_ROWS).map(({ date, name, pending, paid }) => ({
      label: `${name} · ${displayDate(date)} · ${pending > 0 ? "a pagar" : "paga"}`, cents: pending || paid,
    })),
  };
}

function filteredSpending(data: FinanceData, items: Transaction[], month: string, today: string,
  query?: string, details?: boolean): ReadResult {
  const period = monthLabel(month);
  const key = normalizeAiText(query ?? "");
  const categories = key ? data.categories.filter(c => c.type === "expense" &&
    [c.label,categoryLabel(c,data.categories)].some(name => normalizeAiText(name) === key)) : [];
  if (categories.length > 1) return {title:"Qual categoria?",text:"Encontrei categorias com o mesmo nome. Pode informar o nome completo, incluindo a categoria principal?"};
  const category = categories[0];
  const match = (t: Transaction) => t.type === "expense" &&
    (!key || (category ? t.category === category.id : normalizeAiText(t.description).includes(key)));
  const expenses = items.filter(match).sort((a,b) => b.amountCents-a.amountCents);
  const title = category ? categoryLabel(category,data.categories) : key ? "Gastos por descrição" : "Detalhes dos gastos";
  if (!expenses.length && key && !category) return {title,
    text:"Não encontrei essa categoria nem uma despesa com essa descrição em " + period + ". Como ela aparece no seu extrato?"};
  const sum = (list: Transaction[]) => list.reduce((s,t) => s+t.amountCents,0);
  const total = sum(expenses);
  const previous = shiftMonth(month,-1);
  const prior = isISODate(previous + "-01") ? transactionsForMonth(data,previous,today).filter(match) : [];
  const rows: ReadRow[] = [{label:period,cents:total}];
  if (prior.length) rows.push({label:monthLabel(previous),cents:sum(prior)});
  const show = details || !category;
  const limit = MAX_ROWS - rows.length;
  if (show) rows.push(...transactionRows(expenses.slice(0,limit)));
  return {title,summary:{before:"Em " + period + ", esses gastos somam ",cents:total,after:"."},
    text:(category ? "Usei a categoria selecionada." : key ? "Procurei esse termo na descrição dos lançamentos." : "Separei as despesas por valor.") +
      " Incluí despesas pagas e pendentes no mês da cobrança." + (show && expenses.length > limit ? " Mostro os " + limit + " maiores gastos." : ""),
    rows};
}

function comparableMonths({ data, today, month }: ReadContext) {
  const previousMonth = shiftMonth(month, -1);
  if (month > today.slice(0, 7) || !isISODate(`${previousMonth}-01`)) return null;
  const currentMtd = month === today.slice(0, 7) && today !== dateInMonth(month, 31);
  const previousEnd = currentMtd ? dateInMonth(previousMonth, Number(today.slice(8))) : dateInMonth(previousMonth, 31);
  const actual = (entries: Transaction[], end: string) => entries.filter((entry) => {
    if (entry.type === "transfer" || entry.status !== "paid") return false;
    if (!currentMtd) return true;
    const date = entry.invoiceDate ?? (entry.paymentMethod === "credit" ? null : entry.date);
    return date !== null && date <= end;
  });
  return {
    current: actual(transactionsForMonth(data, month, today), today),
    previous: actual(transactionsForMonth(data, previousMonth, today), previousEnd),
    previousMonth,
    period: currentMtd
      ? `Comparei o início dos meses até ${displayDate(today)} e ${displayDate(previousEnd)}.`
      : `Comparei ${monthLabel(month)} e ${monthLabel(previousMonth)}.`,
  };
}

function monthlyComparison(context: ReadContext): Omit<ReadResult, "title"> {
  const periods = comparableMonths(context);
  if (!periods) return { text: "Selecione um mês atual ou passado com um mês anterior disponível." };
  const { current, previous, previousMonth, period } = periods;
  if (!current.length || !previous.length) {
    return { text: "Os dois períodos precisam ter receitas recebidas ou despesas pagas para uma comparação." };
  }
  const old = summarize(previous);
  const now = summarize(current);
  return {
    text: `${period} Considerei os lançamentos realizados com data aplicável ao período.`,
    rows: [
      { label: `Receitas realizadas · ${monthLabel(previousMonth)}`, cents: old.income },
      { label: `Receitas realizadas · ${monthLabel(context.month)}`, cents: now.income },
      { label: `Despesas pagas · ${monthLabel(previousMonth)}`, cents: old.expense },
      { label: `Despesas pagas · ${monthLabel(context.month)}`, cents: now.expense },
      { label: "Variação das despesas em reais", cents: now.expense - old.expense },
    ],
  };
}

function spendingChanges(context: ReadContext): Omit<ReadResult, "title"> {
  const periods = comparableMonths(context);
  if (!periods) return { text: "Selecione um mês atual ou passado com um mês anterior disponível." };
  if (!periods.current.length || !periods.previous.length) {
    return { text: "Registre receitas recebidas ou despesas pagas nos dois períodos para comparar as categorias." };
  }
  const { categories } = context.data;
  const previous = new Map(categoryTotals(periods.previous, categories).map(({ id, total }) => [id, total]));
  const current = new Map(categoryTotals(periods.current, categories).map(({ id, total }) => [id, total]));
  const changes = categories.flatMap((category) => {
    const cents = (current.get(category.id) ?? 0) - (previous.get(category.id) ?? 0);
    return cents ? [{ label: categoryLabel(category, categories), cents }] : [];
  }).sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents) || a.label.localeCompare(b.label, "pt-BR"))
    .slice(0, MAX_ROWS - 3);
  const previousExpense = summarize(periods.previous).expense;
  const currentExpense = summarize(periods.current).expense;
  return {
    text: `${periods.period} Considerei despesas pagas. Valores positivos indicam aumento e negativos indicam queda.` +
      (changes.length ? " Veja abaixo as maiores variações por categoria." : " Nenhuma categoria teve variação."),
    rows: [
      { label: `Despesas pagas · ${monthLabel(periods.previousMonth)}`, cents: previousExpense },
      { label: `Despesas pagas · ${monthLabel(context.month)}`, cents: currentExpense },
      { label: "Variação total", cents: currentExpense - previousExpense },
      ...changes,
    ],
    chart: changes.length ? { title: "Variação por categoria", bars: changes.map((row) => ({ ...row, tone: row.cents > 0 ? "red" : "green" })) } : undefined,
  };
}

function overdueExpenses({ data, today, month }: ReadContext): Omit<ReadResult, "title"> {
  const period = monthLabel(month);
  const items = data.transactions.filter((item) => item.type === "expense" && item.status === "pending" &&
    item.paymentMethod !== "credit" && item.date.startsWith(month) && item.date < today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description, "pt-BR"));
  if (!items.length) return { text: `Nenhuma despesa de ${period} fora do cartão está vencida e ainda pendente.` };
  const rows = transactionRows(items.slice(0, MAX_ROWS - 1));
  const total = items.reduce((sum, item) => sum + item.amountCents, 0);
  return {
    text: `Despesas de ${period} fora do cartão que venceram antes de hoje e continuam pendentes.` +
      (items.length > rows.length ? ` Exibindo as ${rows.length} mais antigas de ${items.length}.` : ""),
    rows: [{ label: "Total vencido no mês", cents: total }, ...rows],
    chart: { title: "Valores das despesas exibidas", bars: rows.map(({ label, cents }) => ({ label, cents, tone: "red" })) },
  };
}

function cashFlowProjection({ data, today, month }: ReadContext): Omit<ReadResult, "title"> {
  const months = [month, shiftMonth(month, 1), shiftMonth(month, 2)].filter((key) => isISODate(`${key}-01`));
  const entries = months.map((key) => {
    const items = transactionsForMonth(data, key, today).filter(({ type }) => type !== "transfer");
    return { label: monthLabel(key), totals: items.length ? summarize(items) : null };
  });
  if (!entries.some(({ totals }) => totals)) {
    return { text: "Ainda faltam receitas ou despesas registradas nesse período para calcular a projeção." };
  }
  const period = entries.length > 1 ? `De ${entries[0].label} até ${entries.at(-1)!.label}.` : `Em ${entries[0].label}.`;
  return {
    text: `${period} O resultado de cada mês usa as receitas e despesas registradas, pagas ou pendentes.`,
    rows: entries.flatMap<ReadRow>(({ label, totals }) => totals ? [
      { label: `Receitas · ${label}`, cents: totals.income + totals.pendingIncome },
      { label: `Despesas · ${label}`, cents: totals.expense + totals.pendingExpense },
      { label: `Resultado previsto · ${label}`, cents: totals.projected },
    ] : [{ label, value: "Sem lançamentos" }]),
    chart: { title: "Resultado previsto por mês", bars: entries.flatMap(({ label, totals }) => totals ? [{
      label, cents: totals.projected, tone: totals.projected < 0 ? "red" : "green",
    }] : []) },
  };
}

export function runReadTool(intent: ReadIntent, { data, today, month: selectedMonth }: ReadContext): ReadResult {
  const title = READ_TOOLS[intent.tool].label;
  const month = intent.month ?? selectedMonth;
  if (!isISODate(`${month}-01`)) return { title, text: "Informe um mês válido para a consulta." };
  const period = monthLabel(month);
  if (intent.tool === "simulate_purchase") {
    const { amountCents, installments } = intent;
    if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > MAX_CENTS ||
      !Number.isInteger(installments) || installments < 1 || installments > MAX_OCCURRENCES || installments > amountCents) {
      return { title, text: "Revise o valor total e a quantidade de parcelas." };
    }
    const first = installmentAmount(amountCents, installments, 0);
    const summary = {before:installments > 1 ? "Em " + installments + "x, a primeira parcela fica em " : "À vista, a compra custa ",
      cents:first,after:". Considerei a primeira cobrança em " + period + "."};
    const items = transactionsForMonth(data, month, today);
    const rows: ReadRow[] = [{ label: "Valor total informado", cents: amountCents }];
    if (installments > 1) {
      rows.push({ label: "Número de parcelas", value: String(installments) }, { label: "Primeira parcela estimada", cents: first });
    }
    if (!items.some((item) => item.type !== "transfer")) {
      return { title, summary, text:"Ainda faltam lançamentos para estimar quanto sobraria no mês da compra.", rows };
    }
    const { projected } = summarize(items);
    for (let index = 1; index < Math.min(installments, MAX_ROWS - 4); index++) {
      const next = shiftMonth(month,index);
      if (next > "2100-12") break;
      const scheduled = transactionsForMonth(data,next,today);
      const cost = installmentAmount(amountCents,installments,index);
      if (scheduled.some(t => t.type !== "transfer")) rows.push({ label: next + " · resultado com parcela", cents:summarize(scheduled).projected-cost });
      else rows.push({label:next + " · parcela (sem outros dados)",cents:cost});
    }
    rows.push({ label: "Resultado previsto antes da compra", cents: projected },
      { label: "Resultado estimado com a compra", cents: projected - first });
    return { title, summary, text:"Usei o total informado, sem juros adicionais. Para escolher o cartão e o vencimento, use Posso comprar? na tela inicial.", rows };
  }
  if (intent.tool === "get_balance") return { title, ...balanceResult(data, today, intent.month, intent.query?.trim()) };
  if (intent.tool === "get_accounts") return {
    title, text: data.accounts.length ? "Veja quais contas estão incluídas no saldo geral." : "Nenhuma conta cadastrada.",
    rows: data.accounts.slice(0, MAX_ROWS).map((account) => ({
      label: account.name, value: account.includeInTotal ? "Incluída no saldo geral" : "Fora do saldo geral",
    })),
  };
  if (intent.tool === "get_credit_cards") return {
    title, text: data.cards.length ? "Limites e dias de fechamento e vencimento cadastrados em Cartões." : "Nenhum cartão cadastrado.",
    rows: data.cards.slice(0, MAX_ROWS).map((card) => ({
      label: `${card.name} · fecha dia ${card.closingDay} · vence dia ${card.dueDay}`, cents: card.limitCents,
    })),
  };
  if (intent.tool === "get_invoices") return { title, ...invoicesResult(data, today, month, intent.query === "next", intent.details) };
  if (intent.tool === "get_categories") {
    const active = data.categories.filter((category) => !isCategoryArchived(category, data.categories));
    return { title, text: active.length > MAX_ROWS ? "Primeiras categorias ativas. Veja a lista completa em Categorias." : "Categorias ativas.",
      rows: active.slice(0, MAX_ROWS).map((category) => ({
        label: categoryLabel(category, data.categories), value: category.type === "expense" ? "Despesa" : "Receita",
      })) };
  }
  if (intent.tool === "get_goals") {
    if (intent.month && intent.month !== today.slice(0, 7)) {
      return { title, text: "O progresso das metas está disponível para os valores atuais cadastrados no Finan." };
    }
    if (!data.goals.length) return { title, text: "Você ainda não cadastrou metas." };
    const { vaultBalances } = investmentPortfolio(data.investments, today);
    return { title, text: "Valores cadastrados nas metas. Metas vinculadas refletem o movimento dos cofres.",
      rows: data.goals.slice(0, Math.floor(MAX_ROWS / 2)).flatMap((goal) => [
        { label: `${goal.name} · reservado`, cents: goalProgress(data.investments, vaultBalances, goal).savedCents },
        { label: `${goal.name} · objetivo`, cents: goal.targetCents },
      ]) };
  }
  if (intent.tool === "get_investments") {
    if (intent.month && intent.month > today.slice(0, 7)) return { title, text: "A carteira cadastrada está disponível até hoje." };
    const date = intent.month && intent.month < today.slice(0, 7) ? dateInMonth(intent.month, 31) : today;
    const portfolio = investmentPortfolio(data.investments, date);
    if (!portfolio.stocks.length && !data.investments.vaults.length) {
      return { title, text: "Ainda não há ativos ou cofres cadastrados em Investimentos." };
    }
    return {
      title, text: `Valores do seu controle até ${displayDate(date)}. Posições sem cotação cadastrada entram pelo custo. As datas nas posições indicam as cotações usadas.`,
      rows: [
        { label: "Saldo dos cofres", cents: portfolio.vaultsCents },
        { label: "Custo das ações em carteira", cents: portfolio.stocks.reduce((sum, stock) => sum + stock.costCents, 0) },
        { label: "Valor estimado das ações", cents: portfolio.stocksCents },
        ...portfolio.stocks.slice(0, MAX_ROWS - 3).map((stock) => ({
          label: `${stock.ticker} · ${stock.quote ? `cotação de ${displayDate(stock.quote.date)}` : "ao custo"}`, cents: stock.valueCents,
        })),
      ],
    };
  }
  if (intent.tool === "get_upcoming") {
    const through = shiftDate(today, 30);
    const items = (intent.month ? transactionsForMonth(data, month, today) : data.transactions)
      .filter((item) => item.type === "expense" && item.status === "pending" && item.paymentMethod !== "credit" &&
        (intent.month || (item.date >= today && item.date <= through)))
      .sort((a, b) => a.date.localeCompare(b.date));
    return { title, summary:items.length ? {before:"Fora do cartão, ainda falta pagar ",cents:items.reduce((sum,t) => sum+t.amountCents,0),
      after:intent.month ? " em " + period + "." : " nos próximos 30 dias."} : undefined,
      text: items.length ? `Despesas pendentes ${intent.month ? `em ${period}` : "nos próximos 30 dias"}. Faturas podem ser consultadas separadamente.`
      : "Nenhuma despesa pendente fora do cartão no período consultado.", rows: transactionRows(items) };
  }
  const context = { data, today, month };
  if (intent.tool === "overdue_expenses") return { title, ...overdueExpenses(context) };
  if (intent.tool === "spending_changes") return { title, ...spendingChanges(context) };
  if (intent.tool === "cash_flow_projection") return { title, ...cashFlowProjection(context) };
  if (intent.tool === "compare_periods") return { title, ...monthlyComparison(context) };

  if (intent.tool === "search_transactions") {
    if (!intent.query?.trim()) return { title, text: "Informe a descrição do lançamento que você quer buscar." };
    const source = intent.month ? transactionsForMonth(data, month, today) : data.transactions;
    const items = filterLaunches(source, { search: intent.query, account: "all", type: "all", category: "all", tag: "all" })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const text = items.length > MAX_ROWS ? "Resultados mais recentes. Refine a busca para ver outros registros."
      : items.length ? "Lançamentos que correspondem à busca." : "Nenhum lançamento corresponde à busca.";
    return { title, text, rows: transactionRows(items) };
  }

  const items = transactionsForMonth(data, month, today);
  if (intent.tool === "analyze_expenses" && (intent.query || intent.details)) {
    return filteredSpending(data,items,month,today,intent.query,intent.details);
  }
  if (intent.tool === "get_transactions") {
    const text = items.length > MAX_ROWS ? `Lançamentos mais recentes de ${period}. Consulte Lançamentos para ver os demais.`
      : items.length ? `Lançamentos de ${period}.` : `Nenhum lançamento registrado em ${period}.`;
    return { title, text, rows: transactionRows(items) };
  }
  const totals = summarize(items);
  if (intent.tool === "get_budgets") {
    const limit = data.settings.monthlyBudgetCents;
    if (!limit) return { title, text: "Nenhum limite mensal geral está definido. Você pode configurá-lo em Ajustes." };
    const spent = totals.expense + totals.pendingExpense;
    return { title, text: `O limite mensal geral considera despesas pagas e pendentes em ${period}.`, rows: [
      { label: "Limite configurado", cents: limit },
      { label: "Despesas registradas", cents: spent },
      { label: spent > limit ? "Acima do limite" : "Margem no limite", cents: Math.abs(limit - spent) },
    ] };
  }
  if (!items.some((item) => item.type !== "transfer")) {
    return { title, text: `Ainda faltam receitas e despesas registradas em ${period} para calcular este resultado.` };
  }
  if (intent.tool === "analyze_expenses") {
    const categories = categoryTotals(items, data.categories);
    return { title, summary:{before:"Suas despesas de " + period + " somam ",cents:totals.expense + totals.pendingExpense,
      after:categories.length ? ". A categoria com maior gasto foi " + categories[0].label + "." : "."},
      text: "Somei gastos pagos e pendentes. Compras no cartão entram no mês da fatura.", rows: [
      { label: "Despesas pagas", cents: totals.expense },
      { label: "Despesas pendentes", cents: totals.pendingExpense },
      ...categories.slice(0, MAX_ROWS - 2).map((category) => ({ label: category.label, cents: category.total })),
    ] };
  }
  if (intent.tool === "analyze_income") return {
    title, summary:{before:"Você recebeu ",cents:totals.income,after:" em " + period + "."},
    text: `Receitas registradas em ${period}, incluindo o salário programado quando configurado.`, rows: [
      { label: "Receitas recebidas", cents: totals.income },
      { label: "Receitas pendentes", cents: totals.pendingIncome },
    ],
  };
  const rows: ReadRow[] = [
    { label: "Receitas recebidas", cents: totals.income },
    { label: "Despesas pagas", cents: totals.expense },
    { label: "Resultado realizado do mês", cents: totals.balance },
    { label: "Receitas pendentes", cents: totals.pendingIncome },
    { label: "Despesas pendentes", cents: totals.pendingExpense },
    { label: "Resultado mensal previsto", cents: totals.projected },
  ];
  if (intent.tool === "generate_report") {
    if (totals.income > 0 && !data.settings.hideAmounts) {
      const percentage = (totals.balance / totals.income).toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });
      rows.push({ label: "Taxa de economia realizada", value: percentage });
    }
    rows.push(...categoryTotals(items, data.categories).slice(0, MAX_ROWS - rows.length)
      .map((category) => ({ label: `Despesas · ${category.label}`, cents: category.total })));
  }
  const forecast = intent.tool === "forecast_balance" || month > today.slice(0,7);
  const result = forecast ? totals.projected : totals.balance;
  const before = forecast ? "A previsão para " + period + " é de " : "Em " + period + ", " +
    (result < 0 ? "as despesas pagas superaram as entradas em " : "sobraram ");
  return { title, summary:{before,cents:forecast ? result : Math.abs(result),after:forecast ? " de resultado no mês." : " considerando o que já entrou e saiu."},
    text: `Resultado de ${period} com os lançamentos registrados. A projeção usa os recebimentos e pagamentos pendentes do mês.`, rows };
}
