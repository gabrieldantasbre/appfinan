import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { displayDate, monthLabel } from "../lib/finance";
import { investmentAmount, isStockOperation, operationLabels } from "../lib/investments";
import { useFinance } from "../state/FinanceProvider";
import type { InvestmentOperation } from "../types";
import { LedgerButton, LedgerIconButton, LedgerSelect, useLedgerTheme } from "./ledger-ui";
import { Icon, Progress, type IconName } from "./ui";

function openOperation(mode: InvestmentOperation["type"], target: { ticker?: string; vaultId?: string } = {}) {
  router.push({ pathname: "/investment-operation", params: { mode, ...target } });
}

function InvestmentBadge({ icon }: { icon: IconName }) {
  const { c } = useLedgerTheme();
  return (
    <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: c.softGreen }}>
      <Icon name={icon} color={c.green} size={22} />
    </View>
  );
}

export function StockPositions() {
  const { c, d } = useLedgerTheme();
  const { portfolio, money } = useFinance();
  return (
    <>
      <View style={d.between}>
        <Text accessibilityRole="header" style={d.heading}>Carteira de ações</Text>
        <LedgerButton title="Registrar compra" icon="add" onPress={() => openOperation("buy")} />
      </View>
      {portfolio.stocks.length === 0 && <View style={d.panel}><Text style={d.muted}>Nenhuma posição aberta em ações.</Text></View>}
      {portfolio.stocks.map((stock) => {
        const change = stock.valueCents - stock.costCents;
        return (
          <View key={stock.ticker} style={d.panel}>
            <View style={d.row}>
              <InvestmentBadge icon="trending-up-outline" />
              <View style={d.grow}>
                <Text style={d.heading}>{stock.ticker}</Text>
                <Text style={d.muted}>{stock.quantity.toLocaleString("pt-BR")} {stock.quantity === 1 ? "ação" : "ações"}</Text>
              </View>
            </View>
            <View style={d.between}>
              <View><Text style={d.muted}>Preço médio</Text><Text style={[d.body, d.number]}>{money(stock.averagePriceCents)}</Text></View>
              <View><Text style={d.muted}>{stock.quote ? "Valor atual" : "Valor pelo custo"}</Text><Text style={[d.heading, d.number]}>{money(stock.valueCents)}</Text></View>
            </View>
            {stock.quote ? (
              <View style={{ gap: 4 }}>
                <Text style={d.muted}>Cotação de {money(stock.quote.priceCents)} em {displayDate(stock.quote.date)}</Text>
                <Text style={[d.body, d.number, { color: change < 0 ? c.red : c.green }]}>
                  {change < 0 ? "Perda em aberto" : "Ganho em aberto"} · {money(Math.abs(change))}
                </Text>
              </View>
            ) : <Text style={d.muted}>Cotação manual pendente.</Text>}
            <View style={[d.row, { flexWrap: "wrap" }]}>
              <LedgerButton title="Comprar" outline onPress={() => openOperation("buy", { ticker: stock.ticker })} />
              <LedgerButton title="Vender" outline onPress={() => openOperation("sell", { ticker: stock.ticker })} />
              <LedgerButton title="Atualizar cotação" outline onPress={() => router.push({ pathname: "/stock-quote", params: { ticker: stock.ticker } })} />
            </View>
          </View>
        );
      })}
    </>
  );
}

export function InvestmentVaults() {
  const { c, d } = useLedgerTheme();
  const { data, portfolio, money } = useFinance();
  const { vaults } = data.investments;
  return (
    <>
      <View style={d.between}>
        <Text accessibilityRole="header" style={d.heading}>Meus cofres</Text>
        <LedgerButton title="Novo cofre" icon="add" onPress={() => router.push("/vault")} />
      </View>
      {vaults.length === 0 && <View style={d.panel}><Text style={d.muted}>Crie um cofre para reservar dinheiro de uma conta.</Text></View>}
      {vaults.map((vault) => {
        const balance = portfolio.vaultBalances.get(vault.id) ?? 0;
        const goal = data.goals.find((item) => item.id === vault.goalId);
        return (
          <View key={vault.id} style={d.panel}>
            <View style={d.row}>
              <InvestmentBadge icon="lock-closed-outline" />
              <View style={d.grow}>
                <Text style={d.heading}>{vault.name}</Text>
                <Text style={[d.body, d.number, { color: c.green, fontWeight: "600" }]}>{money(balance)}</Text>
              </View>
              <LedgerIconButton label={`Editar cofre ${vault.name}`} icon="create-outline" onPress={() => router.push({ pathname: "/vault", params: { id: vault.id } })} />
            </View>
            {goal && (
              <View style={{ gap: 8 }}>
                <Text style={d.muted}>{goal.name} · objetivo de {money(goal.targetCents)}</Text>
                <Progress value={balance / goal.targetCents} />
              </View>
            )}
            <View style={[d.row, { flexWrap: "wrap" }]}>
              <LedgerButton title="Guardar dinheiro" icon="add" onPress={() => openOperation("deposit", { vaultId: vault.id })} />
              <LedgerButton title="Retirar" outline disabled={!balance} onPress={() => openOperation("withdraw", { vaultId: vault.id })} />
            </View>
          </View>
        );
      })}
    </>
  );
}

export function InvestmentHistory() {
  const { c, d } = useLedgerTheme();
  const { data, money } = useFinance();
  const [type, setType] = useState("all");
  const [target, setTarget] = useState("all");
  const [account, setAccount] = useState("all");
  const [month, setMonth] = useState("all");
  const [limit, setLimit] = useState(25);
  const { operations, vaults } = data.investments;
  const names = new Map(vaults.map((vault) => [vault.id, vault.name]));
  const accountNames = new Map(data.accounts.map((item) => [item.id, item.name]));
  const tickers = [...new Set(operations.filter(isStockOperation).map((item) => item.ticker))].sort();
  const months = [...new Set(operations.map((item) => item.date.slice(0, 7)))].sort().reverse();
  const entries = operations.filter((item) => (type === "all" || type === item.type) &&
    (account === "all" || account === item.accountId) && (month === "all" || item.date.slice(0, 7) === month) && (target === "all" || target === (
      isStockOperation(item) ? `stock:${item.ticker}` : `vault:${item.vaultId}`
    ))).reverse().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <View style={d.panel}>
      <Text accessibilityRole="header" style={d.heading}>Histórico de investimentos</Text>
      {operations.length > 0 && (
        <View style={[d.row, { flexWrap: "wrap", alignItems: "flex-start" }]}>
          <View style={[d.grow, { minWidth: 134 }]}><LedgerSelect label="Operação" value={type} onChange={(value) => { setType(value); setLimit(25); }} options={[
            { value: "all", label: "Todas" }, ...Object.entries(operationLabels).map(([value, label]) => ({ value, label })),
          ]} /></View>
          <View style={[d.grow, { minWidth: 134 }]}><LedgerSelect label="Ação ou cofre" value={target} onChange={(value) => { setTarget(value); setLimit(25); }} options={[
            { value: "all", label: "Todos" }, ...tickers.map((ticker) => ({ value: `stock:${ticker}`, label: ticker })),
            ...vaults.map((vault) => ({ value: `vault:${vault.id}`, label: vault.name })),
          ]} /></View>
          <View style={[d.grow, { minWidth: 134 }]}><LedgerSelect label="Conta" value={account} onChange={(value) => { setAccount(value); setLimit(25); }} options={[
            { value: "all", label: "Todas" }, ...data.accounts.map((item) => ({ value: item.id, label: item.name })),
          ]} /></View>
          <View style={[d.grow, { minWidth: 134 }]}><LedgerSelect label="Mês" value={month} onChange={(value) => { setMonth(value); setLimit(25); }} options={[
            { value: "all", label: "Todos" }, ...months.map((value) => ({ value, label: monthLabel(value) })),
          ]} /></View>
        </View>
      )}
      <View>
        {entries.slice(0, limit).map((entry) => {
          const name = isStockOperation(entry) ? entry.ticker : names.get(entry.vaultId);
          const label = `${operationLabels[entry.type]} · ${name}`;
          return (
            <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`Editar ${label}`}
              onPress={() => router.push({ pathname: "/investment-operation", params: { id: entry.id } })}
              style={({ pressed }) => [d.row, { borderTopColor: c.line, borderTopWidth: 1, paddingVertical: 14, gap: 8, opacity: pressed ? 0.7 : 1 }]}>
              <View style={d.grow}>
                <Text style={[d.body, { fontWeight: "600" }]}>{label}</Text>
                <Text style={d.muted}>{displayDate(entry.date)} · {accountNames.get(entry.accountId)}</Text>
              </View>
              <Text style={[d.body, d.number, { textAlign: "right", maxWidth: "44%" }]}>{money(investmentAmount(entry))}</Text>
              <Icon name="chevron-forward" color={c.muted} size={16} />
            </Pressable>
          );
        })}
        {entries.length === 0 && <Text style={d.muted}>{operations.length ? "Nenhuma movimentação nos filtros selecionados." : "As movimentações registradas aparecem aqui."}</Text>}
      </View>
      {entries.length > limit && <LedgerButton title="Mostrar mais" outline onPress={() => setLimit(limit + 25)} />}
    </View>
  );
}
