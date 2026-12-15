import type { Appointment, CreditCard, FinanceData, FirstInvoice, InvestmentData, InvestmentOperation, LaunchOccurrence, LaunchPlan, ReminderPreferences, Transaction, TransactionType } from "../types";
import { goalOptions } from "./goals.ts";
import { frequencies, alertOptions, decodeSnapshot, decodePlanning, decodeRules } from "./preferences.ts";
import { accountIcons, banks } from "./accounts.ts";
import { isActivityArea, type ActivityRecord } from "./activity.ts";
import { appointmentOccursOn, isAppointmentRepeat, isAppointmentTime } from "./appointments.ts";
import { isBillingDay, isCardIcon } from "./cards.ts";
import { categoryIcons, categoryLabel, defaultCategories, isCategoryIcon, type Category } from "./categories.ts";
import { dateInMonth, isISODate, shiftDate, shiftMonth, todayISO } from "./dates.ts";
import { decodeFinanAIState } from "./finan-ai/storage.ts";
import { investmentAmount, investmentPortfolio, investmentTransfers, isStockTicker } from "./investments.ts";

export { dateInMonth, isISODate, shiftMonth, todayISO } from "./dates.ts";

export const MAX_CENTS = 99_999_999_999;
export const MAX_OCCURRENCES = 360;
export const MAX_BACKUP_SIZE = 20_000_000;
const BACKUP_VERSION = 1;
const defaultReminders: ReminderPreferences = { appointments: false, payments: false, appointmentMinutes: 30, paymentDays: 1 };
export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function emptyData(): FinanceData {
  return {
    schemaVersion: 1,
    transactions: [],
    categories: defaultCategories.map((category) => ({ ...category })),
    accounts: [],
    cards: [],
    appointments: [],
    goals: [],
    investments: { vaults: [], quotes: [], operations: [] },
    activity: [],
    savedTags: [],
    settings: {
      name: "",
      monthlyBudgetCents: 0,
      hideAmounts: false,
      monthlySalaryCents: 0,
      salaryDay: 5,
      salaryStartMonth: null,
      salaryAccountId: null,
      theme: "light",
      launchOrder: "desc",
      launchPeriod: "month",
      dailyBalance: false,
      reminders: { ...defaultReminders },
    },
  };
}

export function parseMoney(value: string): number | null {
  const text = value.replace(/^\s*R\$\s*/, "").replace(/\s/g, "");
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) {
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+([,.]\d{1,2})?$/.test(text)) {
    normalized = text.replace(",", ".");
  } else {
    return null;
  }
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
}

export function parseBalance(value: string): number | null {
  const text = value.trim().replace(/^R\$\s*/, "");
  const negative = text.startsWith("-");
  const cents = parseMoney(negative ? text.slice(1) : text);
  return cents === null ? null : negative ? -cents : cents;
}

export function moneyInput(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function currency(cents: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function displayDate(value: string) {
  return value.split("-").reverse().join("/");
}

export function parseDate(value: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return null;
  const iso = value.split("/").reverse().join("-");
  return isISODate(iso) ? iso : null;
}

export function maskDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter(Boolean)
    .join("/");
}

export function monthLabel(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, number - 1, 1));
}

export function invoiceDueDate(purchaseDate: string, card: Pick<CreditCard, "closingDay" | "dueDay">) {
  const purchaseMonth = purchaseDate.slice(0, 7);
  const closingMonth = purchaseDate <= dateInMonth(purchaseMonth, card.closingDay)
    ? purchaseMonth : shiftMonth(purchaseMonth, 1);
  const dueMonth = card.dueDay <= card.closingDay ? shiftMonth(closingMonth, 1) : closingMonth;
  return dateInMonth(dueMonth, card.dueDay);
}

// Parcelas mensais partem de uma única fatura. Cada vencimento usa o dia
// original do cartão, mesmo depois de fevereiro ou de outro mês curto.
export function installmentInvoiceDate(purchaseDate: string, card: Pick<CreditCard, "closingDay" | "dueDay">,
  number: number, firstInvoice: FirstInvoice = "next") {
  const firstMonth = firstInvoice === "closing"
    ? invoiceDueDate(purchaseDate, card).slice(0, 7)
    : shiftMonth(purchaseDate.slice(0, 7), 1);
  return dateInMonth(shiftMonth(firstMonth, number - 1), card.dueDay);
}

export function withCardInvoice(transaction: Transaction, card: CreditCard, previous?: Transaction): Transaction {
  const invoiceDate = previous?.cardId === card.id && previous.date === transaction.date && previous.invoiceDate
    ? previous.invoiceDate : invoiceDueDate(transaction.date, card);
  if (!isISODate(invoiceDate)) throw new Error("O vencimento da fatura deve ficar até dezembro de 2100.");
  return { ...transaction, cardId: card.id, invoiceDate };
}

export function transactionMonth(item: Pick<Transaction, "date" | "paymentMethod" | "invoiceDate">) {
  const month = item.date.slice(0, 7);
  return item.invoiceDate?.slice(0, 7) ?? (item.paymentMethod === "credit" ? shiftMonth(month, 1) : month);
}

export function scheduleDate(start: string, interval: LaunchPlan["interval"], index: number) {
  if (interval === "weekly" || interval === "fortnightly") return shiftDate(start, index * (interval === "weekly" ? 7 : 15));
  const step = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 }[interval];
  return dateInMonth(shiftMonth(start.slice(0, 7), index * step), Number(start.slice(8)));
}

export function launchDates(startDate: string, plan: LaunchPlan) {
  if (!isISODate(startDate)) throw new Error("Informe uma data inicial válida.");
  if (plan.kind === "fixed" && plan.contractStart && (!isISODate(plan.contractStart) || plan.contractStart > startDate))
    throw new Error("O início deve ser anterior ou igual ao primeiro vencimento.");
  if (plan.kind === "fixed" && (!isISODate(plan.endDate) || plan.endDate < startDate)) {
    throw new Error("A data final deve ser igual ou posterior à data inicial.");
  }
  if (plan.kind === "installment" &&
    (!Number.isInteger(plan.count) || plan.count < 2 || plan.count > MAX_OCCURRENCES)) {
    throw new Error(`Informe de 2 a ${MAX_OCCURRENCES} parcelas.`);
  }

  const dates: string[] = [];

  for (let index = 0; index < MAX_OCCURRENCES + 1; index++) {
    if (plan.kind === "installment" && index === plan.count) break;
    const date = scheduleDate(startDate, plan.interval, index);
    if (plan.kind === "fixed" && date > plan.endDate) break;
    if (!isISODate(date)) throw new Error("A última data do lançamento deve ficar até 31/12/2100.");
    if (index === MAX_OCCURRENCES) {
      throw new Error(`O período pode ter até ${MAX_OCCURRENCES} lançamentos. Reduza a data final ou ajuste a frequência.`);
    }
    dates.push(date);
  }
  return dates;
}

export function installmentAmount(total: number, count: number, index: number) {
  return Math.floor(total / count) + (index < total % count ? 1 : 0);
}

export function scheduledTransactions(transaction: Transaction, plan: LaunchPlan, seriesId: string, card?: CreditCard) {
  if (transaction.type === "transfer" || transaction.source) {
    throw new Error("A programação está disponível para receitas e despesas manuais.");
  }
  const dates = launchDates(transaction.date, plan);
  if (!card && transactionMonth({ ...transaction, date: dates[dates.length - 1] }) > "2100-12") {
    throw new Error("A última fatura deve ficar até dezembro de 2100.");
  }
  const base = plan.kind === "installment"
    ? Math.floor(transaction.amountCents / dates.length)
    : transaction.amountCents;
  if (base < 1) throw new Error("O valor total deve permitir pelo menos R$ 0,01 por parcela.");
  const entries = dates.map((date, index): Transaction => ({
    ...transaction,
    date,
    id: index === 0 ? transaction.id : `${seriesId}:${index + 1}`,
    amountCents: plan.kind === "installment" ? installmentAmount(transaction.amountCents, dates.length, index) : base,
    status: index === 0 ? transaction.status : "pending",
    occurrence: { seriesId, kind: plan.kind, number: index + 1, count: dates.length,
      ...(plan.kind === "fixed" ? { frequency:plan.interval, contractStart:plan.contractStart ?? transaction.date } : {}),
      ...(card && plan.kind === "installment" ? { startDate: transaction.date } : {}) },
  }));
  if (!card) return entries;
  if (plan.kind !== "installment" || plan.interval !== "monthly") {
    return entries.map((entry) => withCardInvoice(entry, card));
  }
  if (installmentInvoiceDate(transaction.date, card, entries.length, plan.firstInvoice) > "2100-12-31") {
    throw new Error("A última fatura deve ficar até dezembro de 2100.");
  }
  return entries.map((entry, index) => ({
    ...entry,
    cardId: card.id,
    invoiceDate: installmentInvoiceDate(transaction.date, card, index + 1, plan.firstInvoice),
  }));
}

export function occurrenceLabel(item: Transaction) {
  if (!item.occurrence) return null;
  const { kind, number, count } = item.occurrence;
  return kind === "fixed" ? `Fixo · ${number}` : `Parcela ${number}/${count}`;
}

export function isFuturePendingOccurrence(item: Transaction, selected: Transaction) {
  return item.status === "pending" && Boolean(item.occurrence && selected.occurrence &&
    item.occurrence.seriesId === selected.occurrence.seriesId &&
    item.occurrence.number >= selected.occurrence.number);
}

export function monthlyTransactions(
  transactions: Transaction[],
  month: string,
) {
  return transactions
    .filter((item) => transactionMonth(item) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function salaryTransaction(
  settings: FinanceData["settings"],
  month: string,
  today: string,
): Transaction {
  const date = dateInMonth(month, settings.salaryDay);
  return {
    id: `salary:${month}`,
    type: "income",
    category: "salary",
    description: "Salário mensal",
    amountCents: settings.monthlySalaryCents,
    date,
    status: date <= today ? "paid" : "pending",
    source: "salary",
    ...(settings.salaryAccountId ? { accountId: settings.salaryAccountId } : {}),
  };
}

// Registra os meses decorridos, mesmo se o app ficou fechado, sem duplicar receitas.
export function syncSalary(data: FinanceData, today = todayISO()): FinanceData {
  const { settings } = data;
  if (!settings.monthlySalaryCents || !settings.salaryStartMonth) return data;
  const currentMonth = today.slice(0, 7);
  let changed = false;
  const transactions = data.transactions.map((item) => {
    if (item.source === "salary" && item.status === "pending" && item.date <= today) {
      changed = true;
      return { ...item, status: "paid" as const };
    }
    return item;
  });
  const ids = new Set(transactions.map((item) => item.id));
  for (
    let month = settings.salaryStartMonth;
    month <= currentMonth;
    month = shiftMonth(month, 1)
  ) {
    const item = salaryTransaction(settings, month, today);
    if (!ids.has(item.id)) {
      transactions.push(item);
      changed = true;
    }
  }
  return changed ? { ...data, transactions } : data;
}

export function updateFinanceSettings(
  data: FinanceData,
  updates: Partial<FinanceData["settings"]>,
  today = todayISO(),
): FinanceData {
  const current = syncSalary(data, today);
  const settings = { ...current.settings, ...updates };
  const salaryChanged =
    settings.monthlySalaryCents !== current.settings.monthlySalaryCents ||
    settings.salaryDay !== current.settings.salaryDay ||
    settings.salaryAccountId !== current.settings.salaryAccountId;
  if (!salaryChanged) return { ...current, settings };
  const month = today.slice(0, 7);
  settings.salaryStartMonth = settings.monthlySalaryCents
    ? current.settings.salaryStartMonth ?? month
    : null;
  // O perfil ajusta o mês atual e os próximos, preservando os meses anteriores.
  const transactions = current.transactions.flatMap((item) => {
    if (item.source !== "salary" || item.date.slice(0, 7) < month)
      return [item];
    return settings.monthlySalaryCents
      ? [salaryTransaction(settings, item.date.slice(0, 7), today)]
      : item.status === "paid" ? [item] : [];
  });
  return syncSalary({ ...current, settings, transactions }, today);
}

export function transactionsForMonth(
  data: FinanceData,
  month: string,
  today = todayISO(),
) {
  const items = monthlyTransactions([...data.transactions, ...investmentTransfers(data.investments, month)], month);
  const { settings } = data;
  if (
    settings.monthlySalaryCents > 0 &&
    settings.salaryStartMonth &&
    month >= settings.salaryStartMonth &&
    month > today.slice(0, 7) &&
    !items.some((item) => item.id === `salary:${month}`)
  ) {
    return monthlyTransactions([...items, salaryTransaction(settings, month, today)], month);
  }
  return items;
}

export function creditDebt(transactions: Transaction[], month: string) {
  const nextMonth = shiftMonth(month, 1);
  const nextItems: Transaction[] = [];
  let overdueMonth: string | null = null;
  let currentCents = 0, nextCents = 0, overdueCents = 0;
  for (const item of transactions) {
    if (item.type === "transfer") continue;
    if (item.paymentMethod !== "credit" || item.status === "paid") continue;
    const paymentMonth = transactionMonth(item);
    if (paymentMonth === month) currentCents += item.amountCents;
    else if (paymentMonth === nextMonth) {
      nextCents += item.amountCents;
      nextItems.push(item);
    } else if (paymentMonth < month) {
      overdueCents += item.amountCents;
      if (!overdueMonth || paymentMonth < overdueMonth) overdueMonth = paymentMonth;
    }
  }
  nextItems.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return { currentCents, nextCents, overdueCents, overdueMonth, nextItems };
}

export function nextMonthExpenseForecast(transactions: Transaction[], month: string) {
  const nextMonth = shiftMonth(month, 1);
  let paidCents = 0;
  let pendingCents = 0;
  for (const item of transactions) {
    if (item.type !== "expense" || transactionMonth(item) !== nextMonth) continue;
    if (item.status === "paid") paidCents += item.amountCents;
    else pendingCents += item.amountCents;
  }
  return { nextMonth, paidCents, pendingCents, totalCents: paidCents + pendingCents };
}

export function summarize(transactions: Transaction[]) {
  let income = 0,
    expense = 0,
    pendingIncome = 0,
    pendingExpense = 0;
  for (const item of transactions) {
    if (item.type === "transfer") continue;
    if (item.type === "income") {
      if (item.status === "paid") income += item.amountCents;
      else pendingIncome += item.amountCents;
    } else {
      if (item.status === "paid") expense += item.amountCents;
      else pendingExpense += item.amountCents;
    }
  }
  return {
    income,
    expense,
    pendingIncome,
    pendingExpense,
    balance: income - expense,
    projected: income + pendingIncome - expense - pendingExpense,
  };
}

export function categoryTotals(transactions: Transaction[], catalog = defaultCategories) {
  const totals = new Map<string, number>();
  for (const item of transactions) {
    if (item.type === "expense") {
      totals.set(item.category, (totals.get(item.category) ?? 0) + item.amountCents);
    }
  }
  return catalog
    .filter((category) => category.type === "expense" && totals.has(category.id))
    .map((category) => ({
      ...category,
      label: categoryLabel(category, catalog),
      color: categoryIcons[category.icon].color,
      total: totals.get(category.id) ?? 0,
    }))
    .filter((category) => category.total > 0)
    .sort((a, b) => b.total - a.total);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= max
  );
}

function decodeActivity(value: unknown, invalid: () => Error): ActivityRecord[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw invalid();
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    if (!isRecord(item) || !validText(item.id, 100) || ids.has(item.id) || !isActivityArea(item.area) ||
      !validText(item.title, 100) || (item.detail !== undefined && !validText(item.detail, 200)) ||
      typeof item.at !== "string") throw invalid();
    const time = Date.parse(item.at);
    if (!Number.isFinite(time) || new Date(time).toISOString() !== item.at) throw invalid();
    ids.add(item.id);
    return { id: item.id, at: item.at, area: item.area, title: item.title.trim(),
      ...(item.detail === undefined ? {} : { detail: item.detail.trim() }) };
  });
}

function decodeAppointments(value: unknown, invalid: () => Error): Appointment[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw invalid();
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    if (!isRecord(item) || !validText(item.id, 100) || ids.has(item.id) ||
      !validText(item.title, 100) || typeof item.location !== "string" || item.location.length > 300 ||
      typeof item.date !== "string" || !isISODate(item.date) ||
      typeof item.time !== "string" || (item.time !== "" && !isAppointmentTime(item.time)) ||
      !isAppointmentRepeat(item.repeat) || !Array.isArray(item.completedDates)) throw invalid();
    const appointment = { date: item.date, repeat: item.repeat };
    const completedDates = item.completedDates.map((date: unknown) => {
      if (typeof date !== "string" || !appointmentOccursOn(appointment, date)) throw invalid();
      return date;
    });
    if (new Set(completedDates).size !== completedDates.length) throw invalid();
    ids.add(item.id);
    return { ...appointment, id: item.id, title: item.title.trim(), location: item.location.trim(),
      time: item.time, completedDates };
  });
}

function isCents(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_CENTS
  );
}

function validOccurrence(value: unknown): value is LaunchOccurrence {
  return isRecord(value) &&
    validText(value.seriesId, 80) &&
    (value.kind === "fixed" || value.kind === "installment") &&
    (value.contractStart === undefined || (value.kind === "fixed" && typeof value.contractStart === "string" && isISODate(value.contractStart))) &&
    (value.frequency === undefined || (value.kind === "fixed" && typeof value.frequency === "string" && Object.hasOwn(frequencies,value.frequency))) &&
    (value.startDate === undefined ||
      (value.kind === "installment" && typeof value.startDate === "string" && isISODate(value.startDate))) &&
    typeof value.count === "number" && Number.isInteger(value.count) &&
    value.count >= (value.kind === "installment" ? 2 : 1) && value.count <= (value.kind === "fixed" ? 11000 : MAX_OCCURRENCES) &&
    typeof value.number === "number" && Number.isInteger(value.number) &&
    value.number >= 1 && value.number <= value.count;
}

function decodeInvestments(value: unknown, accounts: Set<string>, goals: Set<string>, invalid: () => Error): InvestmentData {
  if (value === undefined) return { vaults: [], quotes: [], operations: [] };
  if (!isRecord(value) || !Array.isArray(value.vaults) || !Array.isArray(value.quotes) ||
    !Array.isArray(value.operations) || value.operations.length > 50_000) throw invalid();

  const vaultIds = new Set<string>();
  const linkedGoals = new Set<string>();
  const vaults = value.vaults.map((vault: unknown) => {
    if (!isRecord(vault) || !validText(vault.id, 100) || vaultIds.has(vault.id) || !validText(vault.name, 60) ||
      (vault.goalId !== undefined && (typeof vault.goalId !== "string" || !goals.has(vault.goalId) || linkedGoals.has(vault.goalId)))) throw invalid();
    vaultIds.add(vault.id);
    if (vault.goalId !== undefined) linkedGoals.add(vault.goalId);
    return { id: vault.id, name: vault.name.trim(), ...(vault.goalId !== undefined ? { goalId: vault.goalId } : {}) };
  });

  const tickers = new Set<string>();
  const quotes = value.quotes.map((quote: unknown) => {
    if (!isRecord(quote) || !isStockTicker(quote.ticker) || tickers.has(quote.ticker) || !isCents(quote.priceCents) ||
      quote.priceCents === 0 || typeof quote.date !== "string" || !isISODate(quote.date)) throw invalid();
    tickers.add(quote.ticker);
    return { ticker: quote.ticker, priceCents: quote.priceCents, date: quote.date };
  });

  const ids = new Set<string>();
  const operations = value.operations.map((item: unknown): InvestmentOperation => {
    if (!isRecord(item) || !validText(item.id, 100) || ids.has(item.id) || typeof item.date !== "string" ||
      !isISODate(item.date) || typeof item.accountId !== "string" || !accounts.has(item.accountId)) throw invalid();
    ids.add(item.id);
    const entry = { id: item.id, date: item.date, accountId: item.accountId };
    if (item.type === "buy" || item.type === "sell") {
      if (!isStockTicker(item.ticker) || typeof item.quantity !== "number" || !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0 || !isCents(item.priceCents) || item.priceCents === 0) throw invalid();
      const operation: InvestmentOperation = { ...entry, type: item.type, ticker: item.ticker, quantity: item.quantity, priceCents: item.priceCents };
      if (!isCents(investmentAmount(operation))) throw invalid();
      return operation;
    }
    if ((item.type !== "deposit" && item.type !== "withdraw") || typeof item.vaultId !== "string" ||
      !vaultIds.has(item.vaultId) || !isCents(item.amountCents) || item.amountCents === 0) throw invalid();
    return { ...entry, type: item.type, vaultId: item.vaultId, amountCents: item.amountCents };
  });
  const data = { vaults, quotes, operations };
  investmentPortfolio(data);
  return data;
}

export function decodeData(value: unknown, includeFinanAI = false): FinanceData {
  const invalid = () =>
    new Error(
      "Este arquivo não é um backup válido do Finan. Seus dados foram mantidos.",
    );
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.transactions) ||
    !Array.isArray(value.goals) ||
    !isRecord(value.settings)
  )
    throw invalid();
  if (value.transactions.length > 50_000 || value.goals.length > 1_000)
    throw invalid();
  const rawCategories = value.categories === undefined ? defaultCategories : value.categories;
  if (!Array.isArray(rawCategories)) throw invalid();
  const categoryById = new Map<string, Category>();
  const categories = rawCategories.map((item: unknown): Category => {
    if (!isRecord(item) || !validText(item.id, 100) || categoryById.has(item.id) ||
      item.id === "all" || item.id === "transfer" || !validText(item.label, 60) ||
      (item.type !== "expense" && item.type !== "income") || !isCategoryIcon(item.icon) ||
      (item.parentId !== undefined && !validText(item.parentId, 100)) ||
      (item.archived !== undefined && typeof item.archived !== "boolean")) throw invalid();
    const category: Category = {
      id: item.id, label: item.label.trim(), type: item.type, icon: item.icon,
      ...(item.parentId !== undefined ? { parentId: item.parentId } : {}),
      ...(item.archived !== undefined ? { archived: item.archived } : {}),
    };
    categoryById.set(category.id, category);
    return category;
  });
  const salaryCategory = categoryById.get("salary");
  if (salaryCategory?.type !== "income" || salaryCategory.parentId) throw invalid();
  for (const category of categories) {
    if (!category.parentId) continue;
    const parent = categoryById.get(category.parentId);
    if (!parent || parent.parentId || parent.type !== category.type) throw invalid();
  }
  const settings = value.settings;
  const rawAccounts = value.accounts === undefined ? [] : value.accounts;
  if (!Array.isArray(rawAccounts) || rawAccounts.length > 100) throw invalid();
  const accountIds = new Set<string>();
  const accounts = rawAccounts.map((account) => {
    if (!isRecord(account) || !validText(account.id, 100) || accountIds.has(account.id) ||
      !validText(account.name, 60) || !banks.some((bank) => bank.id === account.bankId) ||
      !accountIcons.some((icon) => icon === account.icon) ||
      typeof account.openingBalanceCents !== "number" ||
      !Number.isSafeInteger(account.openingBalanceCents) || Math.abs(account.openingBalanceCents) > MAX_CENTS ||
      typeof account.includeInTotal !== "boolean") throw invalid();
    accountIds.add(account.id);
    return {
      id: account.id, name: account.name.trim(), bankId: account.bankId as string,
      icon: account.icon as FinanceData["accounts"][number]["icon"],
      openingBalanceCents: account.openingBalanceCents, includeInTotal: account.includeInTotal,
    };
  });
  const rawCards = value.cards === undefined ? [] : value.cards;
  if (!Array.isArray(rawCards)) throw invalid();
  const cardIds = new Set<string>();
  const cards = rawCards.map((item: unknown): CreditCard => {
    if (!isRecord(item) || !validText(item.id, 100) || cardIds.has(item.id) ||
      !validText(item.name, 60) || !isCardIcon(item.icon) || !isCents(item.limitCents) ||
      !isBillingDay(item.closingDay) || !isBillingDay(item.dueDay) ||
      (item.paymentAccountId !== null &&
        (typeof item.paymentAccountId !== "string" || !accountIds.has(item.paymentAccountId)))) throw invalid();
    cardIds.add(item.id);
    return {
      id: item.id,
      name: item.name.trim(),
      icon: item.icon,
      limitCents: item.limitCents,
      closingDay: item.closingDay,
      dueDay: item.dueDay,
      paymentAccountId: item.paymentAccountId,
    };
  });
  // Preferências ausentes em backups anteriores recebem os valores iniciais.
  const monthlySalaryCents = settings.monthlySalaryCents === undefined ? 0 : settings.monthlySalaryCents;
  const salaryDay = settings.salaryDay === undefined ? 5 : settings.salaryDay;
  const salaryStartMonth = settings.salaryStartMonth === undefined ? null : settings.salaryStartMonth;
  const salaryAccountId = settings.salaryAccountId === undefined ? null : settings.salaryAccountId;
  const theme = settings.theme === undefined ? "light" : settings.theme;
  const launchOrder = settings.launchOrder === undefined ? "desc" : settings.launchOrder;
  const launchPeriod = settings.launchPeriod === undefined ? "month" : settings.launchPeriod;
  const dailyBalance = settings.dailyBalance === undefined ? false : settings.dailyBalance;
  const reminders = settings.reminders === undefined ? defaultReminders : settings.reminders;
  if (
    typeof settings.name !== "string" ||
    settings.name.length > 40 ||
    typeof settings.hideAmounts !== "boolean" ||
    (theme !== "light" && theme !== "dark") ||
    (launchOrder !== "asc" && launchOrder !== "desc") ||
    (launchPeriod !== "day" && launchPeriod !== "week" && launchPeriod !== "month") ||
    typeof dailyBalance !== "boolean" ||
    !isRecord(reminders) || typeof reminders.appointments !== "boolean" || typeof reminders.payments !== "boolean" ||
    (reminders.appointmentMinutes !== 15 && reminders.appointmentMinutes !== 30 && reminders.appointmentMinutes !== 60) ||
    (reminders.paymentDays !== 0 && reminders.paymentDays !== 1 && reminders.paymentDays !== 3) ||
    !isCents(settings.monthlyBudgetCents) ||
    !isCents(monthlySalaryCents) ||
    typeof salaryDay !== "number" ||
    !Number.isInteger(salaryDay) || salaryDay < 1 || salaryDay > 31 ||
    (salaryStartMonth !== null &&
      (typeof salaryStartMonth !== "string" || !isISODate(`${salaryStartMonth}-01`))) ||
    (monthlySalaryCents > 0 && salaryStartMonth === null) ||
    (monthlySalaryCents === 0 && salaryStartMonth !== null) ||
    (salaryAccountId !== null && (typeof salaryAccountId !== "string" || !accountIds.has(salaryAccountId)))
  )
    throw invalid();
  const ids = new Set<string>();
  const rawPaused = value.paused === undefined ? [] : value.paused;
  const rawRules = value.rules === undefined ? [] : value.rules;
  if (!Array.isArray(rawPaused) || !Array.isArray(rawRules) ||
    value.transactions.length + rawPaused.length + rawRules.length > 50_000) throw invalid();
  const slots = new Set<string>();
  const decoded = [...value.transactions, ...rawPaused, ...rawRules.map(r => r?.template)].map((item): Transaction => {
    if (
      !isRecord(item) ||
      !validText(item.id, 100) ||
      ids.has(item.id) ||
      !validText(item.description, 100) ||
      !isCents(item.amountCents) ||
      item.amountCents === 0 ||
      typeof item.date !== "string" ||
      !isISODate(item.date) ||
      (item.type !== "income" && item.type !== "expense" && item.type !== "transfer") ||
      (item.paidOn !== undefined && (item.status !== "paid" || typeof item.paidOn !== "string" || !isISODate(item.paidOn))) ||
      (item.status !== "paid" && item.status !== "pending") ||
      (item.paymentMethod !== undefined &&
        (item.paymentMethod !== "credit" || item.type !== "expense")) ||
      (item.expenseKind !== undefined &&
        (item.type !== "expense" || item.paymentMethod !== undefined ||
          (item.expenseKind !== "bill" && item.expenseKind !== "personal-debt"))) ||
      (item.cardId !== undefined &&
        (item.paymentMethod !== "credit" || typeof item.cardId !== "string" || !cardIds.has(item.cardId) ||
          typeof item.invoiceDate !== "string" || !isISODate(item.invoiceDate) || item.invoiceDate < item.date)) ||
      (item.cardId === undefined && item.invoiceDate !== undefined) ||
      (item.source !== undefined &&
        (item.source !== "salary" || item.type !== "income" ||
          item.category !== "salary" || item.id !== `salary:${item.date.slice(0, 7)}`)) ||
      (item.id.startsWith("salary:") && item.source !== "salary") ||
      (item.accountId !== undefined && (typeof item.accountId !== "string" || !accountIds.has(item.accountId))) ||
      (item.type === "transfer" && (!item.accountId || !item.destinationAccountId ||
        item.destinationAccountId === item.accountId || !accountIds.has(item.destinationAccountId as string) || item.category !== "transfer")) ||
      (item.type !== "transfer" && item.destinationAccountId !== undefined) ||
      (item.occurrence !== undefined && (!validOccurrence(item.occurrence) || item.type === "transfer" || item.source !== undefined)) ||
      (item.note !== undefined && (typeof item.note !== "string" || item.note.length > 500)) ||
      (item.tags !== undefined && (!Array.isArray(item.tags) || item.tags.length > 10 ||
        item.tags.some((tag) => !validText(tag, 24)) || new Set(item.tags.map((tag) => typeof tag === "string" ? tag.trim() : tag)).size !== item.tags.length)) ||
      (item.type !== "transfer" &&
        (typeof item.category !== "string" || categoryById.get(item.category)?.type !== item.type))
    )
      throw invalid();
    if (validOccurrence(item.occurrence)) {
      const key = item.occurrence.seriesId + ":" + item.occurrence.number;
      if (slots.has(key)) throw invalid();
      slots.add(key);
    }
    ids.add(item.id);
    return {
      ...(typeof item.paidOn === "string" ? { paidOn: item.paidOn } : {}),
      id: item.id,
      description: item.description.trim(),
      amountCents: item.amountCents,
      type: item.type,
      status: item.status,
      category: item.category as string,
      date: item.date,
      ...(item.paymentMethod === "credit" ? { paymentMethod: "credit" as const } : {}),
      ...(item.expenseKind === "bill" || item.expenseKind === "personal-debt" ? { expenseKind: item.expenseKind } : {}),
      ...(typeof item.cardId === "string" && typeof item.invoiceDate === "string" ? { cardId: item.cardId, invoiceDate: item.invoiceDate } : {}),
      ...(item.source === "salary" ? { source: "salary" as const } : {}),
      ...(typeof item.accountId === "string" ? { accountId: item.accountId } : {}),
      ...(typeof item.destinationAccountId === "string" ? { destinationAccountId: item.destinationAccountId } : {}),
      ...(validOccurrence(item.occurrence) ? { occurrence: {
        seriesId: item.occurrence.seriesId,
        kind: item.occurrence.kind,
        number: item.occurrence.number,
        count: item.occurrence.count,
        ...(item.occurrence.contractStart ? { contractStart:item.occurrence.contractStart } : {}),
        ...(item.occurrence.frequency ? { frequency:item.occurrence.frequency } : {}),
        ...(item.occurrence.startDate ? { startDate: item.occurrence.startDate } : {}),
      } } : {}),
      ...(Array.isArray(item.tags) ? { tags: item.tags.map((tag) => (tag as string).trim()) } : {}),
      ...(typeof item.note === "string" ? { note: item.note.trim() } : {}),
    };
  });
  const transactions = decoded.slice(0, value.transactions.length);
  const paused = decoded.slice(value.transactions.length, value.transactions.length + rawPaused.length);
  if (paused.some(t => t.occurrence?.kind !== "fixed" || t.status !== "pending")) throw invalid();
  const rules = decodeRules(rawRules, decoded.slice(transactions.length + paused.length), invalid);
  ids.clear();
  const goals = value.goals.map((item) => {
    if (
      !isRecord(item) ||
      !validText(item.id, 100) ||
      ids.has(item.id) ||
      !validText(item.name, 60) ||
      !isCents(item.targetCents) ||
      item.targetCents === 0 ||
      !isCents(item.savedCents) ||
      (item.protect !== undefined && typeof item.protect !== "boolean") ||
      (item.accountId !== undefined && (typeof item.accountId !== "string" || !accountIds.has(item.accountId))) ||
      item.savedCents > item.targetCents
    )
      throw invalid();
    ids.add(item.id);
    return {
      id: item.id,
      name: item.name.trim(),
      ...goalOptions(item, invalid),
      ...(item.protect !== undefined ? { protect: item.protect } : {}),
      ...(item.accountId !== undefined ? { accountId: item.accountId } : {}),
      targetCents: item.targetCents,
      savedCents: item.savedCents,
    };
  });
  const finanAI = includeFinanAI ? decodeFinanAIState(value.finanAI) : undefined;
  const rawTags = value.savedTags === undefined ? [] : value.savedTags;
  if (!Array.isArray(rawTags) || !rawTags.every((tag) => validText(tag, 24))) throw invalid();
  return {
    schemaVersion: 1,
    ...(value.previousFree !== undefined ? { previousFree:decodeSnapshot(value.previousFree, invalid) } : {}),
    ...(finanAI ? { finanAI } : {}),
    transactions,
    ...(rules.length ? { rules } : {}),
    ...(paused.length ? { paused } : {}),
    categories,
    accounts,
    cards,
    appointments: decodeAppointments(value.appointments, invalid),
    goals,
    investments: decodeInvestments(value.investments, accountIds, ids, invalid),
    activity: decodeActivity(value.activity, invalid),
    savedTags: [...new Set(rawTags.map((tag: string) => tag.trim()))],
    settings: {
      ...(settings.planning !== undefined ? { planning: decodePlanning(settings.planning, categoryById, invalid) } : {}),
      name: settings.name.trim(),
      monthlyBudgetCents: settings.monthlyBudgetCents,
      hideAmounts: settings.hideAmounts,
      monthlySalaryCents,
      salaryDay,
      salaryStartMonth,
      salaryAccountId,
      theme,
      launchOrder,
      launchPeriod,
      dailyBalance,
      reminders: {
        ...alertOptions(reminders, invalid),
        appointments: reminders.appointments,
        payments: reminders.payments,
        appointmentMinutes: reminders.appointmentMinutes,
        paymentDays: reminders.paymentDays,
      },
    },
  };
}

export function serializeBackup(data: FinanceData) {
  const { finanAI: _privateChat, ...financeData } = data;
  void _privateChat;
  return JSON.stringify(
    { app: "appfinan", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: financeData },
    null,
    2,
  );
}

export function parseBackup(text: string) {
  if (text.length > MAX_BACKUP_SIZE)
    throw new Error("O arquivo é muito grande para importar.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("O arquivo não contém um backup JSON válido.");
  }
  if (isRecord(parsed)) {
    if (parsed.app === "appfinan") {
      if (parsed.version !== BACKUP_VERSION)
        throw new Error("Esta versão do backup do Finan não é compatível com o app instalado.");
      return decodeData(parsed.data);
    }
    // Também restaura cópias diretas do formato local usado pelas versões anteriores.
    if (!Object.hasOwn(parsed, "app") && !Object.hasOwn(parsed, "version") && parsed.schemaVersion === 1)
      return decodeData(parsed);
  }
  throw new Error("Escolha um arquivo JSON com um backup do Finan.");
}

export function demoData(date = new Date()): FinanceData {
  const month = todayISO(date).slice(0, 7);
  const transaction = (
    id: string,
    description: string,
    amountCents: number,
    type: TransactionType,
    category: string,
    day: number,
    status: "paid" | "pending" = "paid",
  ): Transaction => ({
    id,
    description,
    amountCents,
    type,
    category,
    date: `${month}-${String(day).padStart(2, "0")}`,
    status,
    accountId: "demo-inter",
  });
  return {
    ...emptyData(),
    accounts: [
      { id: "demo-inter", name: "Minha conta Inter", bankId: "inter", icon: "bank", openingBalanceCents: 50000, includeInTotal: true },
      { id: "demo-nubank", name: "Reserva Nubank", bankId: "nubank", icon: "bank", openingBalanceCents: 100000, includeInTotal: true },
    ],
    settings: { ...emptyData().settings, monthlyBudgetCents: 350_000 },
    transactions: [
      transaction("demo-1", "Salário", 580_000, "income", "salary", 5),
      transaction(
        "demo-2",
        "Projeto freelance",
        85_000,
        "income",
        "freelance",
        12,
      ),
      transaction("demo-3", "Aluguel", 150_000, "expense", "home", 7),
      transaction("demo-4", "Supermercado", 38_640, "expense", "food", 18),
      transaction("demo-5", "Café com amigos", 6_800, "expense", "food", 21),
      transaction("demo-6", "Combustível", 18_000, "expense", "transport", 20),
      transaction("demo-7", "Cinema", 7_600, "expense", "fun", 22),
      transaction(
        "demo-8",
        "Internet",
        11_990,
        "expense",
        "home",
        28,
        "pending",
      ),
    ],
    goals: [
      {
        id: "demo-goal-1",
        name: "Reserva de emergência",
        targetCents: 1_500_000,
        savedCents: 630_000,
      },
      {
        id: "demo-goal-2",
        name: "Próxima viagem",
        targetCents: 500_000,
        savedCents: 125_000,
      },
    ],
  };
}
