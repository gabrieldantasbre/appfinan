import type { BankAccount, FinanceData, Transaction } from "../types";
import { shiftMonth } from "./dates.ts";
import { investmentAmount, isCashIn } from "./investments.ts";

export const banks = [
  { id: "inter", name: "Inter", mark: "in", color: "#FF7A00" },
  { id: "picpay", name: "PicPay", mark: "P", color: "#21C25E" },
  { id: "mercado-pago", name: "Mercado Pago", mark: "mp", color: "#169DDF" },
  { id: "nubank", name: "Nubank", mark: "nu", color: "#8A36D9" },
  { id: "itau", name: "Itaú", mark: "i", color: "#EC7000" },
  { id: "bb", name: "Banco do Brasil", mark: "BB", color: "#D5B924" },
  { id: "caixa", name: "Caixa", mark: "CX", color: "#176BBA" },
  { id: "santander", name: "Santander", mark: "S", color: "#D8333D" },
  { id: "bradesco", name: "Bradesco", mark: "B", color: "#CC2347" },
  { id: "c6", name: "C6 Bank", mark: "C6", color: "#535969" },
  { id: "btg", name: "BTG Pactual", mark: "btg", color: "#315B99" },
  { id: "other", name: "Outro / carteira", mark: "$", color: "#479C69" },
] as const;

export const accountIcons = ["bank", "wallet", "cash", "card", "business", "briefcase"] as const;

export function getBank(id: string) {
  return banks.find((bank) => bank.id === id) ?? banks[banks.length - 1];
}

// O saldo inicial é a base informada pelo usuário, antes dos lançamentos vinculados.
function* balanceEntries(data: FinanceData) {
  for (const item of data.transactions) {
    if (item.status !== "paid") continue;
    const date = item.paidOn ?? item.invoiceDate ?? (item.paymentMethod === "credit" ? shiftMonth(item.date.slice(0, 7), 1) + "-01" : item.date);
    if (item.accountId) yield { accountId: item.accountId, date, amount: item.type === "income" ? item.amountCents : -item.amountCents };
    if (item.type === "transfer" && item.destinationAccountId)
      yield { accountId: item.destinationAccountId, date, amount: item.amountCents };
  }
  for (const operation of data.investments.operations) {
    yield { accountId: operation.accountId, date: operation.date,
      amount: (isCashIn(operation) ? 1 : -1) * investmentAmount(operation) };
  }
}

export function accountBalances(data: FinanceData, asOf: string) {
  const balances = new Map(data.accounts.map((account) => [account.id, account.openingBalanceCents]));
  for (const entry of balanceEntries(data)) {
    const balance = balances.get(entry.accountId);
    if (entry.date <= asOf && balance !== undefined) balances.set(entry.accountId, balance + entry.amount);
  }
  return balances;
}

export function dailyAccountBalances(data: FinanceData, dates: readonly string[], accountId: string) {
  const daily = new Map<string, number>();
  if (!dates.length || accountId === "unassigned") return daily;
  const accounts = data.accounts.filter((account) => accountId === "all" ? account.includeInTotal : account.id === accountId);
  const ids = new Set(accounts.map((account) => account.id));
  const days = [...new Set(dates)].sort();
  const changes = new Map<string, number>();
  for (const entry of balanceEntries(data)) {
    if (ids.has(entry.accountId) && entry.date <= days[days.length - 1])
      changes.set(entry.date, (changes.get(entry.date) ?? 0) + entry.amount);
  }
  const sortedChanges = [...changes].sort(([a], [b]) => a.localeCompare(b));
  let balance = accounts.reduce((total, account) => total + account.openingBalanceCents, 0);
  let index = 0;
  for (const day of days) {
    while (index < sortedChanges.length && sortedChanges[index][0] <= day) {
      balance += sortedChanges[index][1];
      index++;
    }
    daily.set(day, balance);
  }
  return daily;
}

export function generalBalance(accounts: BankAccount[], balances: Map<string, number>) {
  return accounts.reduce((sum, account) => sum + (account.includeInTotal ? balances.get(account.id) ?? 0 : 0), 0);
}

export function accountMatches(item: Transaction, accountId: string) {
  return accountId === "all" || (accountId === "unassigned"
    ? !item.accountId
    : item.accountId === accountId || item.destinationAccountId === accountId);
}

export function filterLaunches(items: Transaction[], filters: {
  account: string; type: string; category: string; tag: string; search: string; cardId?: string;
}) {
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const search = normalize(filters.search.trim());
  return items.filter((item) => accountMatches(item, filters.account) &&
    (!filters.cardId || item.cardId === filters.cardId) &&
    (filters.type === "all" || item.type === filters.type || item.status === filters.type || item.occurrence?.kind === filters.type ||
      (filters.type === "credit" && item.paymentMethod === "credit")) &&
    (filters.category === "all" || item.category === filters.category) &&
    (filters.tag === "all" || item.tags?.includes(filters.tag)) &&
    (!search || normalize([item.description, item.note ?? "", ...(item.tags ?? [])].join(" ")).includes(search)));
}
