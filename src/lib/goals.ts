import type { Goal, InvestmentData } from "../types";
import { dateInMonth, isISODate, shiftMonth } from "./dates.ts";

export const goalIcons = { "flag-outline":"Bandeira", "home-outline":"Casa", "airplane-outline":"Viagem", "car-outline":"Veículo", "school-outline":"Estudos" };
export const goalColors = { green:"Verde", blue:"Azul", purple:"Roxo", warning:"Âmbar" };

export function goalOptions(value: unknown, invalid: () => Error): Partial<Goal> {
  const g = value as Goal;
  if ((g.color !== undefined && (typeof g.color !== "string" || !Object.hasOwn(goalColors,g.color))) ||
      (g.icon !== undefined && (typeof g.icon !== "string" || !Object.hasOwn(goalIcons,g.icon))) ||
      (g.priority !== undefined && !["Alta","Média","Baixa"].includes(g.priority)) ||
      (g.targetDate !== undefined && (typeof g.targetDate !== "string" || !isISODate(g.targetDate))) ||
      (g.monthly !== undefined && (!Number.isSafeInteger(g.monthly) || g.monthly < 0 || g.monthly > 99_999_999_999))) throw invalid();
  if (g.openingSaved !== undefined && (!Number.isSafeInteger(g.openingSaved) || g.openingSaved < 0 ||
    g.openingSaved > 99_999_999_999 || g.history === undefined)) throw invalid();
  let sum = g.openingSaved ?? 0;
  if (g.history !== undefined && (!Array.isArray(g.history) || g.history.some(h => {
    if (!h || typeof h.date !== "string" || !isISODate(h.date) || !Number.isSafeInteger(h.delta) || !h.delta) return true;
    sum += h.delta;
    return sum < 0 || sum > 99_999_999_999;
  }) || sum !== g.savedCents)) throw invalid();
  return { ...(g.color && { color:g.color }), ...(g.icon && { icon:g.icon }), ...(g.priority && {priority:g.priority}),
    ...(g.targetDate && {targetDate:g.targetDate}), ...(g.monthly !== undefined && {monthly:g.monthly}),
    ...(g.openingSaved !== undefined && {openingSaved:g.openingSaved}),
    ...(g.history && { history: g.history.map(({date,delta}) => ({date,delta})) }) };
}

export function withHistory(previous: Goal | undefined, goal: Goal, today: string): Goal {
  const history = previous?.history ?? [];
  const openingSaved = previous?.history ? previous.openingSaved : previous?.savedCents;
  const delta = goal.savedCents - (previous?.savedCents ?? 0);
  return { ...goal, ...(openingSaved !== undefined ? {openingSaved} : {}), history: delta ? [...history, { date: today, delta }] : history };
}

export function contributions(goal: Goal, investments: InvestmentData, today: string) {
  const vault = investments.vaults.find(v => v.goalId === goal.id);
  if (!vault) return goal.history ?? [];
  return investments.operations.flatMap(op => "vaultId" in op && op.vaultId === vault.id && op.date <= today
    ? [{ date: op.date, delta: op.amountCents * (op.type === "deposit" ? 1 : -1) }] : []).sort((a,b) => a.date.localeCompare(b.date));
}

export function goalForecast(goal: Goal, saved: number, today: string, monthly = goal.monthly ?? 0) {
  const remaining = Math.max(0, goal.targetCents - saved);
  const months = !remaining ? 0 : monthly > 0 ? Math.ceil(remaining / monthly) : null;
  const month = today.slice(0,7);
  const day = Number(today.slice(8));
  const finish = months !== null && months < 2500 ? dateInMonth(shiftMonth(month,months),day) : undefined;
  const target = goal.targetDate;
  let slots = 0;
  if (target) {
    slots = (+target.slice(0,4) - +today.slice(0,4)) * 12 + +target.slice(5,7) - +today.slice(5,7);
    if (dateInMonth(target.slice(0,7),day) > target) slots--;
  }
  const required = target ? Math.ceil(remaining / Math.max(1, slots)) : null;
  const status = !remaining ? "Concluída" : !target ? "Sem prazo" : target <= today || (months !== null && months > slots)
    ? "Em atraso" : months === null ? "Sem contribuição" : months < slots ? "Adiantada" : "No prazo";
  return { remaining, months, finish, required, status };
}
