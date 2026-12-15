import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import type { Appointment, BankAccount, CreditCard, FinanceData, Goal, InvestmentOperation, InvestmentVault, LaunchPlan, StockQuote, Transaction, TransactionStatus } from "../types";
import { accountBalances, generalBalance } from "../lib/accounts";
import { appointmentOccursOn } from "../lib/appointments";
import { cardOverview } from "../lib/card-overview";
import type { Category } from "../lib/categories";
import { investmentPortfolio } from "../lib/investments";
import {
  currency,
  decodeData,
  emptyData,
  isFuturePendingOccurrence,
  newId,
  todayISO,
  transactionsForMonth,
  updateFinanceSettings,
} from "../lib/finance";
import { FinanceSession } from "../lib/session";
import { applyFinanAICommand } from "../lib/finan-ai/orchestrator";
import type { AiCommand } from "../lib/finan-ai/types";
import { eraseData, importLegacy, isEmptyProfile, loadData, persistData } from "../lib/storage";
import { withHistory } from "../lib/goals";
import { settle, changeSeries } from "../lib/recurring";
import { adjustInstallmentInvoices, saveManualTransaction } from "../lib/transactions";

type Mutation = (current: FinanceData) => FinanceData;
type CategoryDraft = Pick<Category, "label" | "icon" | "type" | "parentId">;
interface FinanceContextValue {
  data: FinanceData;
  monthlyItems: Transaction[];
  cardsOverview: ReturnType<typeof cardOverview>;
  balances: Map<string, number>;
  totalBalance: number;
  portfolio: ReturnType<typeof investmentPortfolio>;
  salaryError: boolean;
  refreshSalary: () => Promise<void>;
  ready: boolean;
  loadError: boolean;
  demo: boolean;
  today: string;
  agendaPeriod: string | null;
  setAgendaPeriod: (period: string | null) => void;
  month: string;
  setMonth: (month: string) => void;
  money: (cents: number) => string;
  reload: () => Promise<void>;
  dispatchFinanAI: (command: AiCommand) => Promise<void>;
  saveTransaction: (transaction: Transaction, plan?: LaunchPlan, edit?: "following" | "nextInvoice") => Promise<Transaction>;
  manageSeries: (id: string, action: "pause" | "resume" | "cancel") => Promise<void>;
  deleteTransaction: (id: string, cancelFollowing?: boolean) => Promise<void>;
  setTransactionStatuses: (ids: string[], status: TransactionStatus) => Promise<void>;
  deleteTransactions: (ids: string[]) => Promise<void>;
  saveCategory: (draft: CategoryDraft, id?: string) => Promise<void>;
  setCategoryArchived: (id: string, archived: boolean) => Promise<void>;
  saveAccount: (account: BankAccount) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  saveCard: (draft: Omit<CreditCard, "id">, id?: string) => Promise<void>;
  saveAppointment: (draft: Omit<Appointment, "id" | "completedDates">, id?: string) => Promise<void>;
  setAppointmentCompleted: (id: string, date: string, completed: boolean) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  saveGoal: (goal: Goal) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  saveVault: (vault: InvestmentVault) => Promise<void>;
  saveInvestmentOperation: (operation: InvestmentOperation) => Promise<void>;
  saveStockQuote: (quote: StockQuote) => Promise<void>;
  updateSettings: (settings: Partial<FinanceData["settings"]>) => Promise<void>;
  clearMovements: () => Promise<void>;
  eraseProfileData: () => Promise<void>;
  restore: (data: FinanceData) => Promise<void>;
  importLegacyData: () => Promise<void>;
  recordBackupExport: () => Promise<void>;
  startDemo: () => Promise<void>;
  exitDemo: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children, profileId, enabled = true }: {
  children: ReactNode; profileId?: string; enabled?: boolean;
}) {
  const [data, setData] = useState<FinanceData>(emptyData);
  const session = useRef<FinanceSession | null>(null);
  const [ready, setReady] = useState(!enabled);
  const [loadError, setLoadError] = useState(false);
  const [demo, setDemo] = useState(false);
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [agendaPeriod, setAgendaPeriod] = useState<string | null>(null);
  const [today, setToday] = useState(todayISO);
  const [salaryError, setSalaryError] = useState(false);
  const balances = useMemo(() => accountBalances(data, today), [data, today]);
  const totalBalance = generalBalance(data.accounts, balances);
  const portfolio = useMemo(() => investmentPortfolio(data.investments, today), [data.investments, today]);
  const monthlyItems = useMemo(
    () => transactionsForMonth(data, month, today),
    [data, month, today],
  );
  const cardsOverview = useMemo(() => cardOverview(data, today), [data, today]);

  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const loaded = await loadData(profileId);
      setLoadError(false);
      session.current = new FinanceSession(
        loaded,
        (next) => persistData(next, profileId),
        (next, isDemo) => {
          setData(next);
          setDemo(isDemo);
        },
      );
      setData(loaded);
      await session.current.refreshSalary();
      setReady(true);
    } catch {
      setLoadError(true);
    }
  }, [enabled, profileId]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadData(profileId)
      .then(async (loaded) => {
        if (!active) return;
        session.current = new FinanceSession(
          loaded,
          (next) => persistData(next, profileId),
          (next, isDemo) => {
            setData(next);
            setDemo(isDemo);
          },
        );
        setData(loaded);
        await session.current.refreshSalary();
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [enabled, profileId]);

  const mutate = useCallback((update: Mutation) => {
    if (!session.current)
      return Promise.reject(
        new Error("Os dados ainda estão sendo carregados."),
      );
    return session.current.mutate(update).then(() => setSalaryError(false));
  }, []);

  const refreshSalary = useCallback(async () => {
    setToday(todayISO());
    try {
      await session.current?.refreshSalary();
      setSalaryError(false);
    } catch {
      setSalaryError(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setInterval(() => void refreshSalary(), 60_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshSalary();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled, ready, refreshSalary]);

  async function startDemo() {
    await session.current?.startDemo();
    setMonth(todayISO().slice(0, 7));
    setAgendaPeriod(null);
  }

  async function exitDemo() {
    await session.current?.exitDemo();
    await refreshSalary();
    setMonth(todayISO().slice(0, 7));
    setAgendaPeriod(null);
  }

  return (
    <FinanceContext.Provider
      value={{
        data,
        monthlyItems,
        cardsOverview,
        balances,
        totalBalance,
        portfolio,
        salaryError,
        refreshSalary,
        ready,
        loadError,
        reload,
        dispatchFinanAI: (command) => {
          if (!session.current) return Promise.reject(new Error("Os dados ainda estão sendo carregados."));
          return session.current.mutate((current) => applyFinanAICommand(current, command, new Date(), todayISO()), demo);
        },
        demo,
        today,
        agendaPeriod,
        setAgendaPeriod,
        month,
        setMonth,
        money: (cents) =>
          data.settings.hideAmounts ? "R$ ••••" : currency(cents),
        manageSeries: (id, action) => mutate(state => changeSeries(state, id, action, todayISO())),
        saveTransaction: async (transaction, plan, edit) => {
          let saved = transaction;
          await mutate((state) => {
            const current = edit === "nextInvoice" ? adjustInstallmentInvoices(state, transaction) : state;
            const result = saveManualTransaction(current, transaction, plan, edit === "following");
            saved = result.saved;
            return result.data;
          });
          return saved;
        },
        deleteTransaction: (id, cancelFollowing) =>
          mutate((state) => {
            const selected = state.transactions.find((item) => item.id === id);
            if (!selected || selected.source === "salary") return state;
            return {
              ...state,
              ...(cancelFollowing && selected.occurrence ? {
                rules: state.rules?.filter(r => r.id !== selected.occurrence?.seriesId),
                paused: state.paused?.filter(t => !isFuturePendingOccurrence(t, selected)),
              } : {}),
              transactions: state.transactions.filter((item) =>
                cancelFollowing ? !isFuturePendingOccurrence(item, selected) : item.id !== id),
            };
          }),
        setTransactionStatuses: (ids, status) =>
          mutate((state) => {
            const selected = new Set(ids);
            return { ...state, transactions: state.transactions.map((item) =>
              selected.has(item.id) && item.source !== "salary" ? settle(item, status, todayISO()) : item) };
          }),
        deleteTransactions: (ids) =>
          mutate((state) => {
            const selected = new Set(ids);
            return { ...state, transactions: state.transactions.filter((item) =>
              !selected.has(item.id) || item.source === "salary") };
          }),
        saveCategory: (draft, id) =>
          mutate((state) => {
            const catalog = state.categories;
            const existing = catalog.find((item) => item.id === id);
            if (id && !existing) throw new Error("Categoria não encontrada.");
            const label = draft.label.trim();
            const type = existing?.type ?? draft.type;
            const parentId = existing ? existing.parentId : draft.parentId;
            const parent = parentId && catalog.find((item) => item.id === parentId);
            if (!label || label.length > 60) throw new Error("Informe um nome de até 60 caracteres.");
            if (parentId && (!parent || parent.parentId || parent.type !== type || (!existing && parent.archived))) {
              throw new Error("Escolha uma categoria principal ativa.");
            }
            if (catalog.some((item) => item.id !== id && item.type === type && item.parentId === parentId &&
              item.label.localeCompare(label, "pt-BR", { sensitivity: "base" }) === 0)) {
              throw new Error("Já existe uma categoria com esse nome neste grupo.");
            }
            const appearance = { label, icon: draft.icon };
            return {
              ...state,
              categories: existing
                ? catalog.map((item) => item.id === id ? { ...item, ...appearance } : item)
                : [...catalog, { id: newId(), type, ...appearance, ...(parentId ? { parentId } : {}) }],
            };
          }),
        setCategoryArchived: (id, archived) =>
          mutate((state) => ({
            ...state,
            categories: state.categories.map((item) => item.id === id ? { ...item, archived } : item),
          })),
        saveAccount: (account) =>
          mutate((state) => ({
            ...state,
            accounts: state.accounts.some((item) => item.id === account.id)
              ? state.accounts.map((item) => item.id === account.id ? account : item)
              : [...state.accounts, account],
          })),
        deleteAccount: (id) =>
          mutate((state) => {
            if (state.transactions.some((item) => item.accountId === id || item.destinationAccountId === id) || state.settings.salaryAccountId === id)
              throw new Error("Esta conta está vinculada a lançamentos ou ao salário. Mantenha-a para preservar seu histórico.");
            if (state.goals.some(g => g.accountId === id) || state.rules?.some(r => r.template.accountId === id) ||
                state.paused?.some(t => t.accountId === id)) throw new Error("Esta conta está vinculada a metas ou recorrências.");
            if (state.investments.operations.some((item) => item.accountId === id))
              throw new Error("Esta conta está vinculada a movimentações de investimentos.");
            return {
              ...state,
              accounts: state.accounts.filter((account) => account.id !== id),
              cards: state.cards.map((card) => card.paymentAccountId === id ? { ...card, paymentAccountId: null } : card),
            };
          }),
        saveCard: (draft, id) =>
          mutate((state) => {
            if (id && !state.cards.some((card) => card.id === id)) throw new Error("Cartão não encontrado.");
            if (draft.paymentAccountId !== null && !state.accounts.some((account) => account.id === draft.paymentAccountId)) {
              throw new Error("A conta de pagamento selecionada não está disponível.");
            }
            const card = { ...draft, id: id ?? newId() };
            return {
              ...state,
              cards: id ? state.cards.map((item) => item.id === id ? card : item) : [...state.cards, card],
            };
          }),
        saveAppointment: (draft, id) =>
          mutate((state) => {
            const existing = state.appointments.find((item) => item.id === id);
            if (id && !existing) throw new Error("Compromisso não encontrado.");
            const appointment = { ...draft, id: existing?.id ?? newId(),
              completedDates: existing?.completedDates.filter((date) => appointmentOccursOn(draft, date)) ?? [] };
            return { ...state, appointments: existing
              ? state.appointments.map((item) => item.id === existing.id ? appointment : item)
              : [...state.appointments, appointment] };
          }),
        setAppointmentCompleted: (id, date, completed) =>
          mutate((state) => {
            const appointment = state.appointments.find((item) => item.id === id);
            if (!appointment || !appointmentOccursOn(appointment, date)) {
              throw new Error("Este compromisso não está mais agendado nessa data.");
            }
            const dates = new Set(appointment.completedDates);
            if (completed) dates.add(date);
            else dates.delete(date);
            return { ...state, appointments: state.appointments.map((item) =>
              item.id === id ? { ...item, completedDates: [...dates].sort() } : item) };
          }),
        deleteAppointment: (id) =>
          mutate((state) => ({ ...state, appointments: state.appointments.filter((item) => item.id !== id) })),
        saveGoal: (goal) =>
          mutate((state) => ({
            ...state,
            goals: state.goals.some((item) => item.id === goal.id)
              ? state.goals.map((item) => (item.id === goal.id ? withHistory(item, goal, todayISO()) : item))
              : [...state.goals, withHistory(undefined, goal, todayISO())],
          })),
        deleteGoal: (id) =>
          mutate((state) => ({
            ...state,
            goals: state.goals.filter((item) => item.id !== id),
            investments: { ...state.investments, vaults: state.investments.vaults.map((vault) =>
              vault.goalId === id ? { id: vault.id, name: vault.name } : vault) },
          })),
        saveVault: (vault) =>
          mutate((state) => {
            const { vaults } = state.investments;
            if (vault.goalId && (!state.goals.some((goal) => goal.id === vault.goalId) ||
              vaults.some((item) => item.id !== vault.id && item.goalId === vault.goalId))) {
              throw new Error("Escolha uma meta disponível para este cofre.");
            }
            return { ...state, investments: { ...state.investments, vaults: vaults.some((item) => item.id === vault.id)
              ? vaults.map((item) => item.id === vault.id ? vault : item) : [...vaults, vault] } };
          }),
        saveInvestmentOperation: (operation) =>
          mutate((state) => {
            if (!state.accounts.some((account) => account.id === operation.accountId)) {
              throw new Error("Escolha uma conta disponível para esta movimentação.");
            }
            const { operations } = state.investments;
            return { ...state, investments: { ...state.investments, operations: operations.some((item) => item.id === operation.id)
              ? operations.map((item) => item.id === operation.id ? operation : item) : [...operations, operation] } };
          }),
        saveStockQuote: (quote) =>
          mutate((state) => ({ ...state, investments: { ...state.investments, quotes: [
            ...state.investments.quotes.filter((item) => item.ticker !== quote.ticker), quote,
          ] } })),
        updateSettings: (settings) =>
          mutate((state) => updateFinanceSettings(state, settings)),
        clearMovements: async () => {
          if (!session.current) throw new Error("Os dados ainda estão sendo carregados.");
          await session.current.clearMovements();
        },
        eraseProfileData: async () => {
          if (!session.current) throw new Error("Os dados ainda estão sendo carregados.");
          await session.current.erase(() => eraseData(profileId), Boolean(profileId));
        },
        restore: async (next) => {
          if (!session.current) throw new Error("Os dados ainda estão sendo carregados.");
          await session.current.restore(next);
          setSalaryError(false);
        },
        importLegacyData: async () => {
          const target = session.current;
          if (!profileId || !target || demo || !isEmptyProfile(data)) {
            throw new Error("A importação exige uma conta nova, sem dados cadastrados.");
          }
          await importLegacy(profileId, (legacy) => target.mutate((current) => {
            if (!isEmptyProfile(current)) throw new Error("A conta já tem dados cadastrados.");
            return decodeData(legacy);
          }, false));
        },
        recordBackupExport: async () => {
          await session.current?.recordBackupExport();
        },
        startDemo,
        exitDemo,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) throw new Error("FinanceProvider ausente.");
  return context;
}
