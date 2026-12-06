import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LedgerMonthPicker } from "../../components/ledger-ui";
import { NextMonthExpenses } from "../../components/NextMonthExpenses";
import { OverviewBudget } from "../../components/OverviewPanels";
import { PageHeading } from "../../components/PageHeading";
import { useNavigationLayout } from "../../components/navigation-layout";
import { Button, ErrorMessage, Icon, Screen, SectionHeader, TransactionRow } from "../../components/ui";
import { summarize } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";
import { useTheme } from "../../theme";

export default function HomeScreen() {
  const { colors: c, styles: s } = useTheme();
  const { desktop, contentWidth } = useNavigationLayout();
  const { data, monthlyItems: items, money, demo, startDemo, updateSettings } = useFinance();
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const totals = summarize(items);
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

  function openTransaction(type: "expense" | "income") {
    router.push({ pathname: "/transaction", params: { type } });
  }

  return (
    <Screen maxWidth={1060}>
      <PageHeading title={name ? `Olá, ${name}` : "Início"} actions={
        <>
          <View style={styles.period}><LedgerMonthPicker /></View>
          {!desktop && <Pressable style={s.iconButton} accessibilityRole="button" accessibilityLabel="Notificações"
            onPress={() => router.navigate("/notifications")}>
            <Icon name="notifications-outline" size={21} color={c.green} />
          </Pressable>}
        </>
      } />
      <ErrorMessage text={error} />

      <View style={[styles.columns, wide && styles.wide]}>
        <View style={[styles.columns, wide && s.grow]}>
          <View style={[s.card, styles.balance, { backgroundColor: c.softGreen }]}>
            <View style={s.between}>
              <Text accessibilityRole="header" style={[s.body, s.bold]}>Saldo do mês</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={hidden ? "Mostrar valores" : "Ocultar valores"}
                onPress={() => void togglePrivacy()} style={s.iconButton}>
                <Icon name={hidden ? "eye-off-outline" : "eye-outline"} color={c.green} size={20} />
              </Pressable>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.number, styles.balanceValue, { color: c.ink }]}>
              {money(totals.balance)}
            </Text>
            <View style={s.divider} />
            <View style={styles.actions}>
              <View style={s.grow}>
                <Text style={s.label}>Recebido</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, s.body, s.bold, { color: c.green }]}>{money(totals.income)}</Text>
              </View>
              <View style={s.grow}>
                <Text style={s.label}>Pago</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, s.body, s.bold]}>{money(totals.expense)}</Text>
              </View>
            </View>
          </View>
          <View style={styles.actions}>
            <View style={s.grow}><Button title="Nova despesa" onPress={() => openTransaction("expense")} /></View>
            <View style={s.grow}><Button title="Nova receita" secondary onPress={() => openTransaction("income")} /></View>
          </View>
        </View>

        <View style={[s.card, styles.activity, wide && s.grow]}>
          <SectionHeader title="Últimos movimentos" action={items.length ? "Ver todos" : undefined}
            onPress={() => router.push("/transactions")} />
          {items.length ? items.slice(0, 3).map((item) => (
            <View key={item.id}>
              <View style={s.divider} />
              <TransactionRow item={item} />
            </View>
          )) : <Text style={[s.label, styles.empty]}>Nenhum lançamento neste mês.</Text>}
        </View>
      </View>
      {!demo && data.transactions.length === 0 && (
        <Button title="Explorar com exemplos" secondary icon="play-circle-outline" onPress={() => void startDemo()} />
      )}
      <View style={[s.card, styles.monthDetails]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Detalhes do mês"
          accessibilityState={{ expanded }} onPress={() => setExpanded((current) => !current)}
          style={styles.disclosure}>
          <Text style={[s.body, s.bold, s.grow]}>Detalhes do mês</Text>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
        </Pressable>
      </View>
      {expanded && (
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={[styles.columns, wide && s.grow]}>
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
          <View style={[styles.columns, wide && s.grow]}><NextMonthExpenses /></View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { width: 228, maxWidth: "100%" },
  columns: { gap: 14, minWidth: 0 },
  wide: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  balance: { gap: 10 },
  balanceValue: { fontSize: 40, lineHeight: 47, fontWeight: "700", letterSpacing: -1.5 },
  actions: { flexDirection: "row", gap: 10 },
  activity: { gap: 0, paddingVertical: 5 },
  empty: { paddingVertical: 11 },
  monthDetails: { paddingVertical: 0 },
  disclosure: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
});
