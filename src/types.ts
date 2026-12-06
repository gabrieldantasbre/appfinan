import type { Category } from "./lib/categories";
import type { CardIcon } from "./lib/cards";
import type { ActivityRecord } from "./lib/activity";
import type { FinanAIState } from "./lib/finan-ai/types";

export type TransactionType = "income" | "expense" | "transfer";
export type TransactionStatus = "paid" | "pending";
export type ThemeMode = "light" | "dark";
export type ExpenseKind = "bill" | "personal-debt";
export type AppointmentRepeat = "none" | "weekly" | "monthly" | "yearly";

export interface ReminderPreferences {
  appointments: boolean;
  payments: boolean;
  appointmentMinutes: 15 | 30 | 60;
  paymentDays: 0 | 1 | 3;
}

export interface Appointment {
  id: string;
  title: string;
  location: string;
  date: string;
  time: string;
  repeat: AppointmentRepeat;
  completedDates: string[];
}
export type LaunchInterval = "monthly" | "fortnightly" | "weekly";
export type LaunchPlan =
  | { kind: "fixed"; interval: LaunchInterval; endDate: string }
  | { kind: "installment"; interval: LaunchInterval; count: number };

export interface LaunchOccurrence {
  seriesId: string;
  kind: LaunchPlan["kind"];
  number: number;
  count: number;
  startDate?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  amountCents: number;
  category: string;
  date: string;
  status: TransactionStatus;
  paymentMethod?: "credit";
  expenseKind?: ExpenseKind;
  cardId?: string;
  invoiceDate?: string;
  source?: "salary" | "investment";
  accountId?: string;
  destinationAccountId?: string;
  tags?: string[];
  note?: string;
  occurrence?: LaunchOccurrence;
}

export interface BankAccount {
  id: string;
  name: string;
  bankId: string;
  icon: "bank" | "wallet" | "cash" | "card" | "business" | "briefcase";
  openingBalanceCents: number;
  includeInTotal: boolean;
}

export interface CreditCard {
  id: string;
  name: string;
  icon: CardIcon;
  limitCents: number;
  closingDay: number;
  dueDay: number;
  paymentAccountId: string | null;
}

export interface Goal {
  id: string;
  name: string;
  targetCents: number;
  savedCents: number;
}

export interface InvestmentVault {
  id: string;
  name: string;
  goalId?: string;
}

export interface StockQuote {
  ticker: string;
  priceCents: number;
  date: string;
}

interface InvestmentEntry {
  id: string;
  accountId: string;
  date: string;
}

export interface StockOperation extends InvestmentEntry {
  type: "buy" | "sell";
  ticker: string;
  quantity: number;
  priceCents: number;
}

export interface VaultOperation extends InvestmentEntry {
  type: "deposit" | "withdraw";
  vaultId: string;
  amountCents: number;
}

export type InvestmentOperation = StockOperation | VaultOperation;

export interface InvestmentData {
  vaults: InvestmentVault[];
  quotes: StockQuote[];
  operations: InvestmentOperation[];
}

export interface FinanceData {
  schemaVersion: 1;
  finanAI?: FinanAIState;
  transactions: Transaction[];
  categories: Category[];
  accounts: BankAccount[];
  cards: CreditCard[];
  appointments: Appointment[];
  goals: Goal[];
  investments: InvestmentData;
  activity: ActivityRecord[];
  savedTags: string[];
  settings: {
    name: string;
    monthlyBudgetCents: number;
    hideAmounts: boolean;
    monthlySalaryCents: number;
    salaryDay: number;
    salaryStartMonth: string | null;
    salaryAccountId: string | null;
    theme: ThemeMode;
    launchOrder: "asc" | "desc";
    launchPeriod: "day" | "week" | "month";
    dailyBalance: boolean;
    reminders: ReminderPreferences;
  };
}
