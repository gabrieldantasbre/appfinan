import { activityForChanges, type ActivityEvent } from "./activity.ts";
import { decodeData, demoData, emptyData, newId, todayISO } from "./finance.ts";
import { trackFreeChange } from "./planning.ts";
import { syncSignals } from "./alerts.ts";
import { syncFinance } from "./recurring.ts";
import { AI_LIMITS } from "./finan-ai/types.ts";
import type { FinanceData } from "../types";

type Listener = (data: FinanceData, demo: boolean) => void;

// Transições e gravações usam a mesma fila: sair do modo demo nunca grava exemplos.
export class FinanceSession {
  private data: FinanceData;
  private original: FinanceData | null = null;
  private closed = false;
  private queue: Promise<void> = Promise.resolve();
  private persist: (data: FinanceData) => Promise<void>;
  private notify: Listener;
  private getToday: () => string;

  constructor(
    initial: FinanceData,
    persist: (data: FinanceData) => Promise<void>,
    notify: Listener,
    getToday: () => string = todayISO,
  ) {
    this.data = initial;
    this.persist = persist;
    this.notify = notify;
    this.getToday = getToday;
  }

  private enqueue(action: () => Promise<void> | void) {
    const task = this.queue.then(() => {
      if (this.closed) throw new Error("O perfil foi encerrado.");
      return action();
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async commit(next: FinanceData, events: ActivityEvent[]) {
    const at = new Date().toISOString();
    const updated = events.length ? {
      ...next,
      activity: [...events.map((event) => ({ ...event, id: newId(), at })), ...next.activity],
    } : next;
    if (this.original === null) await this.persist(updated);
    this.data = updated;
    this.notify(updated, this.original !== null);
  }

  mutate(update: (current: FinanceData) => FinanceData, expectedDemo?: boolean) {
    return this.enqueue(async () => {
      if (expectedDemo !== undefined && expectedDemo !== (this.original !== null)) {
        throw new Error("Os dados ativos mudaram. Abra a conversa novamente.");
      }
      const today = this.getToday();
      const updated = syncFinance(update(syncFinance(this.data, today)), today);
      const next = syncSignals(trackFreeChange(this.data,updated,today),new Date());
      await this.commit(decodeData(next, true), activityForChanges(this.data, next));
    });
  }

  refreshSalary() {
    return this.enqueue(async () => {
      const next = syncSignals(syncFinance(this.data, this.getToday()), new Date());
      if (next === this.data) return;
      await this.commit(decodeData(next, true), activityForChanges(this.data, next));
    });
  }

  recordBackupExport() {
    return this.enqueue(() => this.commit(this.data, [{ area: "backups", title: "Exportação de backup iniciada" }]));
  }

  clearMovements() {
    return this.enqueue(() => {
      if (this.original !== null) throw new Error("Saia da demonstração para excluir lançamentos.");
      const { data } = this;
      const savedTags = [...new Set([...data.savedTags, ...data.transactions.flatMap((item) => item.tags ?? [])])];
      const next: FinanceData = {
        ...data,
        transactions: [],
        savedTags,
        investments: { ...data.investments, operations: [] },
        activity: data.activity.filter((item) => item.area !== "transactions" && item.area !== "investments"),
        settings: { ...data.settings, monthlySalaryCents: 0, salaryStartMonth: null },
        ...(data.finanAI && { finanAI: { ...data.finanAI, proposals: [] } }),
      };
      delete next.previousFree;
      delete next.rules;
      delete next.paused;
      return this.commit(next, [{ area: "settings", title: "Movimentações financeiras excluídas" }]);
    });
  }

  erase(remove: () => Promise<void>, close: boolean) {
    return this.enqueue(async () => {
      if (this.original !== null) throw new Error("Saia da demonstração para excluir o perfil.");
      await remove();
      if (close) this.closed = true;
      this.data = emptyData();
      this.notify(this.data, false);
    });
  }

  restore(data: FinanceData) {
    return this.enqueue(() => {
      const next = syncFinance(decodeData(data), this.getToday());
      const validated = decodeData(next);
      const history = new Map(this.data.activity.map((item) => [item.id, item]));
      for (const item of validated.activity) {
        if (!history.has(item.id)) history.set(item.id, item);
      }
      const activity = [...history.values()].sort((a, b) => b.at.localeCompare(a.at));
      const finanAI = this.data.finanAI;
      const retainedAI = finanAI && {
        ...finanAI,
        permissions: { mode: "disabled" as const, grants: [] },
        proposals: [],
        conversations: finanAI.conversations.map((conversation) => ({
          ...conversation,
          messages: conversation.messages.filter((message) => !message.permission && !message.proposalId),
        })),
        activity: [{ id: newId(), time: new Date().toISOString(), label: "Acessos e propostas limpos após restaurar backup" },
          ...finanAI.activity].slice(0, AI_LIMITS.activity),
      };
      return this.commit({ ...validated, activity, ...(retainedAI ? { finanAI: retainedAI } : {}) }, [
        { area: "backups", title: "Backup restaurado" }, ...activityForChanges(data, next),
      ]);
    });
  }

  startDemo() {
    return this.enqueue(async () => {
      if (this.original !== null) return;
      this.original = this.data;
      await this.commit(demoData(), [{ area: "settings", title: "Demonstração iniciada" }]);
    });
  }

  exitDemo() {
    return this.enqueue(() => {
      if (this.original === null) return;
      this.data = this.original;
      this.original = null;
      this.notify(this.data, false);
    });
  }
}
