import { BudgetRows, DueCard, FreeCard, GoalsSummary } from "../../components/PlanningCards";
import { defaults } from "../../lib/preferences";
import { projection } from "../../lib/projection";
import type { DashboardCard } from "../../types";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LedgerMonthPicker } from "../../components/ledger-ui";
import { NextMonthExpenses } from "../../components/NextMonthExpenses";
import { OverviewBudget } from "../../components/OverviewPanels";
import { HomeActions } from "../../components/HomeActions";
import { ActionPressable } from "../../components/Motion";
import { useNavigationLayout } from "../../components/navigation-layout";
import { Button, ErrorMessage, Icon, Screen, SectionHeader, TransactionRow } from "../../components/ui";
import { summarize } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";
import { useTheme } from "../../theme";

export default function HomeScreen() {
  const { colors: c, styles: s } = useTheme();
  const { desktop, contentWidth } = useNavigationLayout();
  const { data, totalBalance, today, monthlyItems: items, money, demo, startDemo, updateSettings, cardsOverview: { alert } } = useFinance();
  const [error, setError] = useState("");
  const [openingDemo, setOpeningDemo] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const totals = summarize(items);
  const projectedBalance = projection(data, today, 1)[0].balance;
  const hidden = data.settings.hideAmounts;
  const wide = contentWidth >= 820;
  const name = data.settings.name.trim().split(/\s+/)[0];

  async function togglePrivacy() {
    try {
      await updateSettings({ hideAmounts: !hidden });
      setError("");
    } catch {
      setError("Não foi possível salvar a preferência. Tente novamente.");
    }
  }

  async function openDemo() {
    if (openingDemo) return;
    setOpeningDemo(true);
    setError("");
    try {
      await startDemo();
    } catch {
      setError("Não foi possível abrir a demonstração. Tente novamente.");
    } finally {
      setOpeningDemo(false);
    }
  }

  const p = data.settings.planning ?? defaults;
  const visible = p.order.filter(id => !p.hidden.includes(id));
  const balanceFirst = visible[0] === "balance";
  const privacy = (onBalance: boolean) => (
    <ActionPressable accessibilityLabel={hidden ? "Mostrar valores" : "Ocultar valores"}
      onPress={() => void togglePrivacy()} style={onBalance ? styles.privacy : s.iconButton}>
      <Icon name={hidden ? "eye-off-outline" : "eye-outline"} color={onBalance ? "#FFFFFF" : c.green} size={21} />
    </ActionPressable>
  );

  const cards: Record<DashboardCard, React.ReactNode> = {
    free: <FreeCard />, budgets: <BudgetRows />, goals: <GoalsSummary />, due: <DueCard />,
    balance: (
      <View style={[styles.balance, { backgroundColor: c.balance }]}>
        <View pointerEvents="none" style={styles.ring} />
        <View pointerEvents="none" style={[styles.ring, styles.outerRing]} />
        <View style={s.between}>
          <Text accessibilityRole="header" style={[styles.caption, s.bold]}>Saldo atual</Text>
          {privacy(true)}
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.number, styles.balanceValue]}>{money(totalBalance)}</Text>
        <View style={s.between}>
          <Text style={[styles.caption, s.grow]}>Previsto no fim do mês atual</Text>
          <Text style={[styles.amount, s.number, !hidden && projectedBalance < 0 && styles.negative]}>{money(projectedBalance)}</Text>
        </View>
        <View style={styles.divider} />
        <View style={s.between}>
          <Text style={[styles.caption, s.grow]}>Resultado do mês selecionado</Text>
          <Text style={[styles.amount, s.number, !hidden && totals.balance < 0 && styles.negative]}>{money(totals.balance)}</Text>
        </View>
        <View style={styles.actions}>
          <View style={s.grow}>
            <View style={styles.metric}>
              <Icon name="arrow-down" color="#9DF3BC" size={16} />
              <Text style={styles.caption}>Recebido</Text>
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, styles.amount]}>{money(totals.income)}</Text>
          </View>
          <View style={s.grow}>
            <View style={styles.metric}>
              <Icon name="arrow-up" color="#FFB9A9" size={16} />
              <Text style={styles.caption}>Pago</Text>
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, styles.amount]}>{money(totals.expense)}</Text>
          </View>
        </View>
      </View>
    ),
    recent: <View style={[s.card, styles.activity]}>
          <SectionHeader title="Últimos movimentos" action={items.length ? "Ver todos" : undefined}
            onPress={() => router.push("/transactions")} />
          {items.length ? items.slice(0, 3).map((item) => (
            <View key={item.id}>
              <View style={s.divider} />
              <TransactionRow item={item} />
            </View>
          )) : <Text style={[s.label, styles.empty]}>Nenhum lançamento neste mês.</Text>}
        </View>,
    details: <><View style={[s.card, styles.monthDetails]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Detalhes do mês"
          accessibilityState={{ expanded }} onPress={() => setExpanded((current) => !current)}
          style={styles.disclosure}>
          <Text style={[s.body, s.bold, s.grow]}>Detalhes do mês</Text>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
        </Pressable>
      </View>
      {expanded && (
        <View style={styles.columns}>
          <View style={styles.columns}>
            {(totals.pendingExpense > 0 || totals.pendingIncome > 0) && (
              <View style={s.card}>
                <View style={s.between}>
                  <Text accessibilityRole="header" style={s.sectionTitle}>Previsão do mês</Text>
                  <Text style={[s.body, s.number, s.bold]}>{money(totals.projected)}</Text>
                </View>
                <View style={styles.actions}>
                  <View style={s.grow}><Text style={s.label}>A pagar</Text><Text style={[s.body, s.number]}>{money(totals.pendingExpense)}</Text></View>
                  <View style={s.grow}><Text style={s.label}>A receber</Text><Text style={[s.body, s.number]}>{money(totals.pendingIncome)}</Text></View>
                </View>
              </View>
            )}
            <OverviewBudget expenses={totals.expense + totals.pendingExpense} />
            <View style={styles.actions}>
              <View style={s.grow}><Button title="Gastos por categoria" secondary
                onPress={() => router.navigate({ pathname: "/reports", params: { view: "categories" } })} /></View>
              <View style={s.grow}><Button title="Metas" secondary onPress={() => router.navigate("/goals")} /></View>
            </View>
          </View>
          <View style={styles.columns}><NextMonthExpenses /></View>
        </View>
      )}</>,
  };
  return (
    <Screen maxWidth={1060}>
      <View style={[styles.header, contentWidth >= 620 && styles.topRow]}>
        <View style={[s.row, contentWidth >= 620 && s.grow]}>
          <Text accessibilityRole="header" style={[s.title, s.grow]}>{name ? `Olá, ${name}` : "Início"}</Text>
          {p.hidden.includes("balance") && privacy(false)}
          {!desktop && <ActionPressable style={s.iconButton} accessibilityLabel={alert ? "Alertas, com alerta de faturas" : "Alertas"}
            onPress={() => router.navigate("/notifications")}>
            <Icon name="notifications-outline" size={21} color={c.green} />
            {alert && <View style={[styles.dot, { backgroundColor: alert === "critical" ? c.red : c.warning }]} />}
          </ActionPressable>}
        </View>
        <View style={contentWidth >= 620 && styles.period}><LedgerMonthPicker /></View>
      </View>
      <ErrorMessage text={error} />
      <View style={[styles.columns, wide && styles.topRow]}>
        {balanceFirst && <View style={wide && s.grow}>{cards.balance}</View>}
        <View style={[styles.columns, wide && s.grow]}>
          <HomeActions />
          {!demo && data.transactions.length === 0 && (
            <Button title="Explorar com exemplos" secondary icon="play-circle-outline" busy={openingDemo} onPress={() => void openDemo()} />
          )}
        </View>
      </View>
      <View style={[styles.columns, wide && styles.wide]}>
        {visible.slice(balanceFirst ? 1 : 0).map(id =>
          <View key={id} style={[styles.columns, wide && { width: "48%", flexGrow: 1 }]}>{cards[id]}</View>)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { width: 228, maxWidth: "100%" },
  columns: { gap: 14, minWidth: 0 },
  wide: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 20 },
  header: { gap: 12 },
  topRow: { flexDirection: "row", gap: 20 },
  dot: { width: 8, height: 8, position: "absolute", top: 9, right: 10, borderRadius: 4 },
  balance: { gap: 10, flexGrow: 1, justifyContent: "center", padding: 20, paddingTop: 12, borderRadius: 24, overflow: "hidden" },
  ring: { position: "absolute", width: 234, height: 234, borderRadius: 117, borderWidth: 32,
    borderColor: "#9DF3BC0D", right: -84, top: -110 },
  outerRing: { width: 326, height: 326, borderRadius: 163, right: -130, top: -156 },
  privacy: { width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF18", borderRadius: 22 },
  caption: { fontSize: 14, lineHeight: 20, color: "#D3EADF" },
  balanceValue: { marginTop: -8, fontSize: 38, lineHeight: 46, fontWeight: "700", letterSpacing: -1.4, color: "#FFFFFF" },
  amount: { fontWeight: "600", fontSize: 15, lineHeight: 22, color: "#FFFFFF" },
  negative: { color: "#FFB9A9" },
  metric: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 2 },
  divider: { height: 1, backgroundColor: "#FFFFFF33", marginVertical: 3 },
  actions: { flexDirection: "row", gap: 10 },
  activity: { gap: 0, paddingVertical: 5 },
  empty: { paddingVertical: 11 },
  monthDetails: { paddingVertical: 0 },
  disclosure: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
});
