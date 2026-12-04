import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LedgerError, LedgerIconButton, LedgerMonthPicker, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { OverviewAccounts, OverviewBudget, OverviewCards, OverviewPending } from "../../components/OverviewPanels";
import { OverviewSpending } from "../../components/OverviewSpending";
import { useNavigationLayout } from "../../components/navigation-layout";
import { Icon } from "../../components/ui";
import { categoryTotals, summarize } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";

const shortcuts = [
  { type: "expense", title: "Despesa", icon: "arrow-up-circle-outline", color: "red" },
  { type: "income", title: "Receita", icon: "arrow-down-circle-outline", color: "green" },
  { type: "transfer", title: "Transferência", icon: "swap-horizontal-outline", color: "muted" },
] as const;

export default function OverviewScreen() {
  const { c, d } = useLedgerTheme();
  const { contentWidth: width } = useNavigationLayout();
  const { data, monthlyItems, month, money, updateSettings } = useFinance();
  const [privacyError, setPrivacyError] = useState("");
  const totals = summarize(monthlyItems);
  const expenses = categoryTotals(monthlyItems, data.categories);
  const expenseTotal = totals.expense + totals.pendingExpense;
  const pending = monthlyItems.filter((item) => item.status === "pending").sort((a, b) => a.date.localeCompare(b.date));
  const toPay = pending.filter((item) => item.type === "expense");
  const toReceive = pending.filter((item) => item.type === "income");
  const cardPending = toPay.reduce((sum, item) => item.paymentMethod === "credit" ? sum + item.amountCents : sum, 0);
  const hidden = data.settings.hideAmounts;
  const wide = width >= 860;

  async function togglePrivacy() {
    try {
      await updateSettings({ hideAmounts: !hidden });
      setPrivacyError("");
    } catch {
      setPrivacyError("Não foi possível atualizar a visibilidade dos valores.");
    }
  }

  return (
    <LedgerScreen maxWidth={1240}>
      <View style={d.between}>
        <Text accessibilityRole="header" style={d.title}>Visão geral</Text>
        <View style={{ width: width < 550 ? "100%" : 272 }}><LedgerMonthPicker /></View>
      </View>
      <View style={[d.panel, styles.summary]}>
        <View style={[d.row, styles.totals]}>
          <LedgerIconButton label={hidden ? "Mostrar valores" : "Ocultar valores"}
            icon={hidden ? "eye-off-outline" : "eye-outline"} onPress={() => void togglePrivacy()} />
          <View style={[d.grow, styles.metric]}>
            <Text style={d.label}>Receita mensal</Text>
            <Text style={[d.heading, d.number, { color: c.green }]}>{money(totals.income)}</Text>
            <Text style={d.muted}>Recebida</Text>
          </View>
          <View style={[d.grow, styles.metric, { paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: c.line }]}>
            <Text style={d.label}>Despesa mensal</Text>
            <Text style={[d.heading, d.number, { color: c.red }]}>{money(totals.expense)}</Text>
            <Text style={d.muted}>Paga</Text>
          </View>
        </View>
        <View style={styles.shortcuts}>
          {shortcuts.map((item) => (
            <Pressable key={item.type} accessibilityRole="button" accessibilityLabel={`Nova ${item.title.toLowerCase()}`}
              onPress={() => router.push({ pathname: "/transaction", params: { type: item.type } })}
              style={({ pressed }) => [d.chip, d.row, styles.shortcut, { opacity: pressed ? 0.7 : 1 }]}>
              <Icon name={item.icon} size={18} color={c[item.color]} />
              <Text style={d.body}>{item.title}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Novo lançamento" onPress={() => router.push("/transaction")}
            style={({ pressed }) => [styles.add, { backgroundColor: c.primary, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="add" size={23} color={c.onPrimary} />
          </Pressable>
        </View>
        <LedgerError text={privacyError} />
      </View>
      <View style={[styles.columns, wide && { flexDirection: "row" }]}>
        <View style={[styles.columns, wide && d.grow]}>
          <OverviewAccounts />
          <OverviewPending key={`${month}-expense`} type="expense" items={toPay} total={totals.pendingExpense} />
          <OverviewPending key={`${month}-income`} type="income" items={toReceive} total={totals.pendingIncome} />
        </View>
        <View style={[styles.columns, wide && d.grow]}>
          <OverviewCards pending={cardPending} />
          <OverviewSpending expenses={expenses} total={expenseTotal} />
          <OverviewBudget expenses={expenseTotal} />
        </View>
      </View>
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 },
  totals: { flexGrow: 1, flexShrink: 1, flexBasis: 248, maxWidth: 420, gap: 10 },
  metric: { gap: 2 },
  shortcuts: { maxWidth: "100%", flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  shortcut: { paddingHorizontal: 12, gap: 6 },
  add: { minWidth: 44, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  columns: { gap: 16 },
});
