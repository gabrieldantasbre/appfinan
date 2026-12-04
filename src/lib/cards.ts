import type { Transaction } from "../types";

export const cardIcons = [
  { name: "card-outline", label: "Cartão" },
  { name: "wallet-outline", label: "Carteira" },
  { name: "business-outline", label: "Banco" },
  { name: "diamond-outline", label: "Diamante" },
  { name: "airplane-outline", label: "Avião" },
  { name: "globe-outline", label: "Globo" },
] as const;

export type CardIcon = (typeof cardIcons)[number]["name"];

export function isCardIcon(value: unknown): value is CardIcon {
  return cardIcons.some((icon) => icon.name === value);
}

export function isBillingDay(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 31;
}

export function cardUsage(transactions: readonly Transaction[], today: string) {
  const startedSeries = new Set<string>();
  for (const item of transactions) {
    if (item.occurrence?.kind === "installment" && (item.occurrence.startDate ?? item.date) <= today)
      startedSeries.add(item.occurrence.seriesId);
  }
  const usage = new Map<string, number>();
  for (const item of transactions) {
    if (!item.cardId || item.paymentMethod !== "credit" || item.status !== "pending") continue;
    if (item.occurrence?.kind === "installment" ? !startedSeries.has(item.occurrence.seriesId) : item.date > today) continue;
    usage.set(item.cardId, (usage.get(item.cardId) ?? 0) + item.amountCents);
  }
  return usage;
}
