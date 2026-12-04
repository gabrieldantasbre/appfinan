import type { Goal, InvestmentData, InvestmentOperation, StockOperation, StockQuote, Transaction } from "../types";

export const operationLabels = { buy: "Compra", sell: "Venda", deposit: "Depósito", withdraw: "Retirada" } as const;

export function isStockOperation(operation: InvestmentOperation): operation is StockOperation {
  return operation.type === "buy" || operation.type === "sell";
}

export function isStockTicker(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z][A-Z0-9.-]{0,14}$/.test(value);
}

export function isCashIn(operation: InvestmentOperation) {
  return operation.type === "sell" || operation.type === "withdraw";
}

export function investmentAmount(operation: InvestmentOperation) {
  return isStockOperation(operation) ? operation.quantity * operation.priceCents : operation.amountCents;
}

export function investmentTransfers(data: InvestmentData, month: string): Transaction[] {
  const names = new Map(data.vaults.map((vault) => [vault.id, vault.name]));
  return data.operations.filter((operation) => operation.date.slice(0, 7) === month).map((operation) => ({
    id: `investment:${operation.id}`,
    date: operation.date,
    type: "transfer",
    source: "investment",
    status: "paid",
    category: "transfer",
    amountCents: investmentAmount(operation),
    description: `${operationLabels[operation.type]} · ${isStockOperation(operation) ? operation.ticker : names.get(operation.vaultId)}`,
    ...(isCashIn(operation) ? { destinationAccountId: operation.accountId } : { accountId: operation.accountId }),
  }));
}

interface Position {
  ticker: string;
  quantity: number;
  costCents: number;
}

export function investmentPortfolio(data: InvestmentData, asOf?: string) {
  const vaultBalances = new Map(data.vaults.map((vault) => [vault.id, 0]));
  const vaultNames = new Map(data.vaults.map((vault) => [vault.id, vault.name]));
  const positions = new Map<string, Position>();
  const ordered = data.operations.filter((operation) => !asOf || operation.date <= asOf)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const operation of ordered) {
    const amount = investmentAmount(operation);
    if (!isStockOperation(operation)) {
      const balance = (vaultBalances.get(operation.vaultId) ?? 0) + (isCashIn(operation) ? -amount : amount);
      if (balance < 0) throw new Error(`A retirada supera o saldo do cofre “${vaultNames.get(operation.vaultId)}” na data registrada.`);
      vaultBalances.set(operation.vaultId, balance);
      continue;
    }

    const { ticker, quantity } = operation;
    const previous = positions.get(ticker) ?? { ticker, quantity: 0, costCents: 0 };
    if (operation.type === "buy") {
      const nextQuantity = previous.quantity + quantity;
      if (!Number.isSafeInteger(nextQuantity)) throw new Error(`A quantidade da posição em ${ticker} é muito alta.`);
      positions.set(ticker, { ticker, quantity: nextQuantity, costCents: previous.costCents + amount });
    } else {
      const remaining = previous.quantity - quantity;
      if (remaining < 0) throw new Error(`A venda de ${ticker} supera a quantidade disponível na data registrada.`);
      const divisor = BigInt(previous.quantity);
      const remainingCost = Number((BigInt(previous.costCents) * BigInt(remaining) + divisor / 2n) / divisor);
      positions.set(ticker, { ticker, quantity: remaining, costCents: remainingCost });
    }
  }

  const quotes = new Map(data.quotes.filter((quote) => !asOf || quote.date <= asOf).map((quote) => [quote.ticker, quote]));
  const stocks = [...positions.values()].filter((position) => position.quantity > 0).map((position) => {
    const quote: StockQuote | undefined = quotes.get(position.ticker);
    const valueCents = quote ? quote.priceCents * position.quantity : position.costCents;
    if (!Number.isSafeInteger(valueCents)) throw new Error(`O valor da posição em ${position.ticker} é muito alto.`);
    return { ...position, quote, valueCents, averagePriceCents: Math.round(position.costCents / position.quantity) };
  }).sort((a, b) => a.ticker.localeCompare(b.ticker));
  const stocksCents = stocks.reduce((sum, stock) => sum + stock.valueCents, 0);
  const vaultsCents = [...vaultBalances.values()].reduce((sum, balance) => sum + balance, 0);
  if (!Number.isSafeInteger(stocksCents + vaultsCents)) throw new Error("O total dos investimentos é muito alto.");
  return { stocks, stocksCents, vaultBalances, vaultsCents };
}

export function goalProgress(data: InvestmentData, balances: ReadonlyMap<string, number>, goal: Goal) {
  const vault = data.vaults.find((item) => item.goalId === goal.id);
  return { vault, savedCents: vault ? balances.get(vault.id) ?? 0 : goal.savedCents };
}
