import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CategoryReport } from "../../components/CategoryReport";
import { LedgerMonthPicker, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { ReportAnalysis } from "../../components/ReportAnalysis";
import { Icon } from "../../components/ui";

const views = [
  { id: "ai", label: "Modo IA", icon: "sparkles-outline" },
  { id: "categories", label: "Categorias", icon: "pie-chart-outline" },
] as const;

export default function ReportsScreen() {
  const { c, d } = useLedgerTheme();
  const [view, setView] = useState<(typeof views)[number]["id"]>("ai");
  return (
    <LedgerScreen maxWidth={1120}>
      <View style={d.between}>
        <Text accessibilityRole="header" style={d.title}>Relatórios</Text>
        <View role="group" accessibilityLabel="Mês do relatório" style={{ width: "100%", maxWidth: 300 }}><LedgerMonthPicker /></View>
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="Tipos de relatório" style={[d.row, { flexWrap: "wrap", gap: 8 }]}>
        {views.map(({ id, label, icon }) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label} aria-selected={view === id}
            onPress={() => setView(id)} style={[d.row, d.chip, view === id && d.activeChip, { justifyContent: "center" }]}>
            <Icon name={icon} size={18} color={view === id ? c.green : c.muted} />
            <Text style={[d.body, view === id && { color: c.green, fontWeight: "600" }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ display: view === "ai" ? "flex" : "none", gap: 16 }}><ReportAnalysis /></View>
      <View style={{ display: view === "categories" ? "flex" : "none", gap: 16 }}><CategoryReport /></View>
    </LedgerScreen>
  );
}
