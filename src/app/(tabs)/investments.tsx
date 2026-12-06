import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { InvestmentHistory, InvestmentVaults, StockPositions } from "../../components/InvestmentSections";
import { LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { Icon } from "../../components/ui";
import { useFinance } from "../../state/FinanceProvider";

const sections = [
  { value: "stocks", label: "Ações" },
  { value: "vaults", label: "Cofres" },
  { value: "history", label: "Histórico" },
] as const;

export default function InvestmentsScreen() {
  const { c, d } = useLedgerTheme();
  const { portfolio, money } = useFinance();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const selected = section === "vaults" || section === "history" ? section : "stocks";

  return (
    <LedgerScreen title="Investimentos" subtitle="Acompanhe ações, cofres e movimentações.">
      <View style={[d.panel, { backgroundColor: c.softGreen }]}>
        <View style={d.between}>
          <View style={d.grow}>
            <Text style={d.label}>Total em investimentos</Text>
            <Text style={[d.title, d.number]}>{money(portfolio.stocksCents + portfolio.vaultsCents)}</Text>
          </View>
          <Icon name="bar-chart-outline" color={c.green} size={30} />
        </View>
        <View style={[d.row, { alignItems: "flex-start" }]}>
          <View style={d.grow}><Text style={d.label}>Em ações</Text><Text style={[d.body, d.number, styles.breakdown]}>{money(portfolio.stocksCents)}</Text></View>
          <View style={d.grow}><Text style={d.label}>Em cofres</Text><Text style={[d.body, d.number, styles.breakdown]}>{money(portfolio.vaultsCents)}</Text></View>
        </View>
        {portfolio.stocks.some((stock) => !stock.quote) && <Text style={d.label}>Posições sem cotação entram pelo custo.</Text>}
      </View>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {sections.map((item) => (
          <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: item.value === selected }}
            onPress={() => router.setParams({ section: item.value })}
            style={[styles.tab, { borderColor: item.value === selected ? c.green : c.line }]}>
            <Text style={[d.body, { color: item.value === selected ? c.green : c.muted, fontWeight: "600" }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      {selected === "stocks" && <StockPositions />}
      {selected === "vaults" && <InvestmentVaults />}
      {selected === "history" && <InvestmentHistory />}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  breakdown: { fontWeight: "600" },
  tabs: { flexDirection: "row" },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, paddingVertical: 8 },
});
