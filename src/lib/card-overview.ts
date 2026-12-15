import type { FinanceData } from "../types";
import { cardUsage } from "./cards.ts";
import { shiftMonth } from "./dates.ts";
import { transactionMonth } from "./finance.ts";

export const CARD_BILL_WARNING_SHARE = 0.5;
export const CARD_BILL_CRITICAL_SHARE = 1;

function emptySpending() {
  return { currentSpentCents: 0, nextDueCents: 0, nextPaidCents: 0 };
}

export function cardOverview(data: Pick<FinanceData, "cards" | "transactions" | "settings">, today: string) {
  const currentMonth = today.slice(0, 7);
  const nextMonth = shiftMonth(currentMonth, 1);
  const usage = cardUsage(data.transactions, today);
  const totals = { ...emptySpending(), limitCents: 0, usedCents: 0, availableCents: 0, overLimitCents: 0 };
  const unassigned = emptySpending();
  const byCard = new Map(data.cards.map((card) => {
    const limitCents = card.limitCents;
    const usedCents = usage.get(card.id) ?? 0;
    const availableCents = Math.max(0, limitCents - usedCents);
    const overLimitCents = Math.max(0, usedCents - limitCents);
    totals.limitCents += limitCents;
    totals.usedCents += usedCents;
    totals.availableCents += availableCents;
    totals.overLimitCents += overLimitCents;
    return [card.id, { ...emptySpending(), limitCents, usedCents, availableCents, overLimitCents, dueDates: [] as string[] }];
  }));

  for (const item of data.transactions) {
    if (item.type !== "expense" || item.paymentMethod !== "credit") continue;
    const card = item.cardId ? byCard.get(item.cardId) : undefined;
    const spending = card ?? unassigned;
    const invoiceMonth = transactionMonth(item);
    if (invoiceMonth === currentMonth) {
      spending.currentSpentCents += item.amountCents;
      totals.currentSpentCents += item.amountCents;
    }
    if (invoiceMonth !== nextMonth) continue;
    if (item.status === "paid") {
      spending.nextPaidCents += item.amountCents;
      totals.nextPaidCents += item.amountCents;
    } else {
      spending.nextDueCents += item.amountCents;
      totals.nextDueCents += item.amountCents;
      if (card && item.invoiceDate && !card.dueDates.includes(item.invoiceDate)) card.dueDates.push(item.invoiceDate);
    }
  }
  for (const card of byCard.values()) card.dueDates.sort();

  const salaryCents = data.settings.monthlySalaryCents;
  const salaryShare = salaryCents > 0 ? totals.nextDueCents / salaryCents : null;
  let alert: "high" | "critical" | null = null;
  if (salaryShare !== null) {
    if (salaryShare >= CARD_BILL_CRITICAL_SHARE) alert = "critical";
    else if (salaryShare >= CARD_BILL_WARNING_SHARE) alert = "high";
  }

  return { nextMonth, totals, byCard, unassigned, salaryCents, salaryShare, alert };
}
