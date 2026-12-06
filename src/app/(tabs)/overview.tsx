import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LedgerButton, LedgerError, LedgerIconButton, LedgerMonthPicker, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { OverviewAccounts, OverviewBudget, OverviewCards, OverviewPending } from "../../components/OverviewPanels";
import { OverviewSpending } from "../../components/OverviewSpending";
import { useNavigationLayout } from "../../components/navigation-layout";
import { PageHeading } from "../../components/PageHeading";
import { categoryTotals, summarize } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";

const sections = [
  { id: "summary", title: "Resumo" },
  { id: "spending", title: "Gastos" },
  { id: "pending", title: "Pendências" },
] as const;

export default function OverviewScreen() {
  const { c, d } = useLedgerTheme();
  const { contentWidth: width } = useNavigationLayout();
  const { data, monthlyItems, month, money, updateSettings } = useFinance();
  const [privacyError, setPrivacyError] = useState("");
  const [section, setSection] = useState<(typeof sections)[number]["id"]>("summary");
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
    <LedgerScreen maxWidth={1060}>
      <PageHeading title="Visão geral"
        actions={<View style={styles.period}><LedgerMonthPicker /></View>} />
      <View style={d.between}>
        <View accessibilityRole="tablist" accessibilityLabel="Visão geral" style={styles.tabs}>
          {sections.map(({ id, title }) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: section === id }}
              onPress={() => setSection(id)} style={[d.chip, section === id && d.activeChip]}>
              <Text style={[d.body, section === id && { color: c.green, fontWeight: "700" }]}>{title}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[d.row, styles.actionRow]}>
          <LedgerButton title="Novo lançamento" icon="add" onPress={() => router.push("/transaction")} />
          <LedgerIconButton label={hidden ? "Mostrar valores" : "Ocultar valores"}
            icon={hidden ? "eye-off-outline" : "eye-outline"} onPress={() => void togglePrivacy()} />
        </View>
      </View>
      <LedgerError text={privacyError} />
      {section === "summary" && (
        <View style={styles.columns}>
          <View style={[d.panel, d.row, styles.metrics]}>
            <View style={d.grow}>
              <Text style={d.label}>Receitas recebidas</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number, { color: c.green }]}>{money(totals.income)}</Text>
            </View>
            <View style={[d.grow, styles.secondMetric, { borderColor: c.line }]}>
              <Text style={d.label}>Despesas pagas</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number]}>{money(totals.expense)}</Text>
            </View>
          </View>
          <View style={[styles.columns, wide && styles.wide]}>
            <View style={wide && d.grow}><OverviewAccounts /></View>
            <View style={wide && d.grow}><OverviewCards pending={cardPending} /></View>
          </View>
        </View>
      )}
      {section === "spending" && (
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={wide && d.grow}><OverviewSpending expenses={expenses} total={expenseTotal} /></View>
          <View style={wide && d.grow}><OverviewBudget expenses={expenseTotal} /></View>
        </View>
      )}
      {section === "pending" && (
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={wide && d.grow}><OverviewPending key={`${month}-expense`} type="expense" items={toPay} total={totals.pendingExpense} /></View>
          <View style={wide && d.grow}><OverviewPending key={`${month}-income`} type="income" items={toReceive} total={totals.pendingIncome} /></View>
        </View>
      )}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  period: { width: 228, maxWidth: "100%" },
  metrics: { alignItems: "stretch", gap: 14 },
  secondMetric: { borderLeftWidth: 1, paddingLeft: 14 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 6, maxWidth: "100%" },
  actionRow: { gap: 8 },
  columns: { gap: 16 },
  wide: { flexDirection: "row", alignItems: "flex-start" },
});
