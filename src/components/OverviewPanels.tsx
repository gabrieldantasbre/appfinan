import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFinance } from "../state/FinanceProvider";
import type { Transaction } from "../types";
import { CardBadge } from "./CardBadge";
import { BankBadge, useLedgerTheme } from "./ledger-ui";
import { Icon, Progress, TransactionRow, type IconName } from "./ui";

export function OverviewAction({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const { c, d } = useLedgerTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [d.chip, d.row, { alignSelf: "flex-start", backgroundColor: c.softGreen,
        borderColor: "transparent", gap: 7, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={17} color={c.green} />
      <Text style={[d.label, { color: c.green, fontWeight: "600", flexShrink: 1 }]}>{label}</Text>
    </Pressable>
  );
}

export function OverviewAccounts() {
  const { c, d } = useLedgerTheme();
  const { data, balances, totalBalance, portfolio, money } = useFinance();
  const investmentValue = portfolio.stocksCents + portfolio.vaultsCents;
  return (
    <View style={d.panel}>
      <Text accessibilityRole="header" style={d.heading}>Minhas contas</Text>
      <View style={{ paddingLeft: 11, borderLeftWidth: 3, borderColor: c.green, gap: 2 }}>
        <Text style={d.muted}>Saldo geral · hoje</Text>
        <Text style={[d.heading, d.number]}>{money(totalBalance)}</Text>
      </View>
      {investmentValue > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Ver investimentos" onPress={() => router.push("/investments")}
          style={({ pressed }) => [d.between, { minHeight: 44, opacity: pressed ? 0.7 : 1 }]}>
          <Text style={d.muted}>Em investimentos</Text>
          <Text style={[d.body, d.number, { fontWeight: "600" }]}>{money(investmentValue)}</Text>
        </Pressable>
      )}
      {data.accounts.length > 0 ? (
        <View>
          {data.accounts.slice(0, 4).map((account) => (
            <View key={account.id}>
              <View style={d.divider} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Ver lançamentos de ${account.name}`}
                onPress={() => router.push({ pathname: "/transactions", params: { accountId: account.id } })}
                style={({ pressed }) => [d.row, { paddingVertical: 12, gap: 9, opacity: pressed ? 0.7 : 1 }]}>
                <BankBadge bankId={account.bankId} icon={account.icon} size={34} />
                <View style={d.grow}>
                  <Text style={[d.body, { fontWeight: "600" }]}>{account.name}</Text>
                  {!account.includeInTotal && <Text style={d.muted}>Fora do saldo geral</Text>}
                </View>
                <Text style={[d.body, d.number, { maxWidth: "40%", textAlign: "right" }]}>{money(balances.get(account.id) ?? 0)}</Text>
                <Icon name="chevron-forward" size={15} color={c.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : <Text style={d.muted}>Nenhuma conta cadastrada.</Text>}
      <View style={d.between}>
        <OverviewAction label="Adicionar conta" icon="add-circle-outline" onPress={() => router.push("/account")} />
        {data.accounts.length > 0 && <OverviewAction label="Ver contas" icon="wallet-outline" onPress={() => router.push("/accounts")} />}
      </View>
    </View>
  );
}

export function OverviewCards({ pending }: { pending: number }) {
  const { c, d } = useLedgerTheme();
  const { data, money, month, cardsOverview } = useFinance();
  const { totals, unassigned } = cardsOverview;
  return (
    <View style={d.panel}>
      <Text accessibilityRole="header" style={d.heading}>Cartões de crédito</Text>
      {data.cards.length > 0 ? (
        <View style={{ gap: 12 }}>
          {data.cards.slice(0, 3).map((card) => (
            <Pressable key={card.id} accessibilityRole="button" accessibilityLabel={`Abrir cartão ${card.name}`}
              onPress={() => router.push({ pathname: "/card", params: { id: card.id } })}
              style={({ pressed }) => [d.row, { minHeight: 44, opacity: pressed ? 0.7 : 1 }]}>
              <CardBadge icon={card.icon} size={38} />
              <View style={d.grow}>
                <Text style={[d.body, { fontWeight: "600" }]}>{card.name}</Text>
                <Text style={d.muted}>Vence dia {card.dueDay}</Text>
              </View>
              <View style={{ maxWidth: "42%", alignItems: "flex-end" }}>
                <Text style={d.muted}>Limite</Text>
                <Text style={[d.body, d.number, { textAlign: "right" }]}>{money(card.limitCents)}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ alignItems: "center", gap: 9, paddingVertical: 4 }}>
          <CardBadge />
          <Text style={d.muted}>Nenhum cartão cadastrado.</Text>
        </View>
      )}
      {pending > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Ver lançamentos de cartão de crédito"
          onPress={() => router.navigate({ pathname: "/transactions", params: { transactionType: "credit", periodMonth: month } })}
          style={({ pressed }) => [d.between, { minHeight: 44, borderTopColor: c.line, borderTopWidth: 1, opacity: pressed ? 0.7 : 1 }]}>
          <Text style={d.muted}>Compras pendentes na fatura do mês</Text>
          <Text style={[d.body, d.number, { color: c.purple, fontWeight: "600" }]}>{money(pending)}</Text>
        </Pressable>
      )}
      {data.cards.length > 0 && (
        <View style={d.between}>
          <Text style={d.muted}>Limite disponível somado</Text>
          <Text style={[d.body, d.number, { color: c.green, fontWeight: "600" }]}>{money(totals.availableCents)}</Text>
        </View>
      )}
      <View style={d.between}>
        <OverviewAction label="Adicionar cartão" icon="add-circle-outline" onPress={() => router.push("/card")} />
        {(data.cards.length > 0 || unassigned.currentSpentCents > 0 || unassigned.nextDueCents > 0 || unassigned.nextPaidCents > 0) && (
          <OverviewAction label="Visão dos cartões" icon="card-outline" onPress={() => router.navigate("/cards")} />
        )}
      </View>
    </View>
  );
}

export function OverviewPending({ items, total, type }: {
  items: Transaction[]; total: number; type: "expense" | "income";
}) {
  const { c, d } = useLedgerTheme();
  const { money } = useFinance();
  const [limit, setLimit] = useState(3);
  const isIncome = type === "income";
  const color = isIncome ? c.green : c.red;
  return (
    <View style={[d.panel, { gap: items.length ? 10 : 14 }]}>
      <View style={d.row}>
        <Icon name={isIncome ? "arrow-down-circle-outline" : "arrow-up-circle-outline"} color={color} size={23} />
        <Text accessibilityRole="header" style={[d.heading, d.grow]}>{isIncome ? "Receitas a receber" : "Despesas a pagar"}</Text>
      </View>
      {items.length ? (
        <>
          <Text style={[d.heading, d.number, { color }]}>{money(total)}</Text>
          <View>
            {items.slice(0, limit).map((item) => (
              <View key={item.id} style={{ borderTopWidth: 1, borderTopColor: c.line }}>
                <TransactionRow item={item} />
              </View>
            ))}
          </View>
          {items.length > limit && <OverviewAction label={isIncome ? "Mostrar mais receitas" : "Mostrar mais despesas"}
            icon="chevron-down" onPress={() => setLimit(limit + 10)} />}
        </>
      ) : <Text style={d.muted}>{isIncome ? "Nenhuma receita pendente neste mês." : "Nenhuma despesa pendente neste mês."}</Text>}
    </View>
  );
}

export function OverviewBudget({ expenses }: { expenses: number }) {
  const { c, d } = useLedgerTheme();
  const { data, money } = useFinance();
  const budget = data.settings.monthlyBudgetCents;
  const remaining = budget - expenses;
  const color = remaining < 0 ? c.red : c.green;
  return (
    <View style={d.panel}>
      <View style={d.row}>
        <Icon name="speedometer-outline" color={c.green} size={23} />
        <Text accessibilityRole="header" style={[d.heading, d.grow]}>Limite de gastos</Text>
      </View>
      {budget > 0 ? (
        <>
          <View style={d.between}>
            <Text style={[d.heading, d.number]}>{money(expenses)}</Text>
            <Text style={d.muted}>de {money(budget)} no mês</Text>
          </View>
          {!data.settings.hideAmounts && <Progress value={expenses / budget} color={color} />}
          <Text style={[d.body, { color }]}>
            {remaining < 0 ? `${money(-remaining)} acima do limite` : `${money(remaining)} disponíveis`}
          </Text>
        </>
      ) : <Text style={d.muted}>Nenhum limite mensal definido.</Text>}
      <OverviewAction label={budget ? "Ajustar limite" : "Definir limite"} icon="settings-outline" onPress={() => router.push("/profile")} />
    </View>
  );
}
