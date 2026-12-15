import { router, useLocalSearchParams } from "expo-router";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AdvancedReport } from "../../components/AdvancedReport";
import { CategoryReport } from "../../components/CategoryReport";
import { LedgerButton, LedgerMonthPicker, useLedgerTheme } from "../../components/ledger-ui";
import { PageHeading } from "../../components/PageHeading";
import { ReportAnalysis } from "../../components/ReportAnalysis";
import { useNavigationLayout } from "../../components/navigation-layout";
import { Icon } from "../../components/ui";
import { useFinance } from "../../state/FinanceProvider";
import { layout } from "../../theme";

const views = [
  { id: "advanced", label: "Evolução", icon: "trending-up-outline" },
  { id: "ai", label: "Modo IA", icon: "sparkles-outline" },
  { id: "categories", label: "Categorias", icon: "pie-chart-outline" },
] as const;

export default function ReportsScreen() {
  const { c, d } = useLedgerTheme();
  const { desktop } = useNavigationLayout();
  const { demo, salaryError, refreshSalary } = useFinance();
  const { view: requestedView } = useLocalSearchParams<{ view?: string }>();
  const view = requestedView === "categories" ? "categories" : requestedView === "advanced" ? "advanced" : "ai";
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={d.screen}>
      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.header, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={[styles.inner, styles.controls, desktop && styles.desktopControls]}>
            <PageHeading title="Relatórios" actions={
              <View role="group" accessibilityLabel="Mês do relatório" style={styles.month}><LedgerMonthPicker /></View>
            } />
            <View accessibilityRole="tablist" accessibilityLabel="Tipos de relatório" style={[d.row, styles.tabs]}>
              {views.map(({ id, label, icon }) => (
                <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label} aria-selected={view === id}
                  onPress={() => router.setParams({ view: id })} style={[d.row, d.chip, view === id && d.activeChip]}>
                  <Icon name={icon} size={18} color={view === id ? c.green : c.muted} />
                  <Text style={[d.body, view === id && { color: c.green, fontWeight: "600" }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {demo && <Text style={[d.muted, { color: c.warning }]}>Demonstração · dados fictícios</Text>}
            {salaryError && <LedgerButton title="Tentar atualizar salário novamente" onPress={() => void refreshSalary()} />}
          </View>
        </View>
        <View style={[styles.body, view !== "ai" && styles.hidden]}>
          <ReportAnalysis />
        </View>
        {view === "advanced" && <ScrollView style={styles.body} contentContainerStyle={[styles.inner, styles.categories]}><AdvancedReport /></ScrollView>}
        <ScrollView style={[styles.body, view !== "categories" && styles.hidden]}
          contentContainerStyle={[styles.inner, styles.categories]}>
          <CategoryReport />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { borderBottomWidth: 1 },
  inner: { width: "100%", maxWidth: layout.pageWidth, alignSelf: "center" },
  controls: { padding: layout.gutter, gap: 10 },
  desktopControls: { paddingHorizontal: layout.desktopGutter, paddingTop: 26 },
  month: { width: 236, maxWidth: "100%" },
  tabs: { flexWrap: "wrap", gap: 8 },
  body: { flex: 1, minHeight: 0 },
  hidden: { display: "none" },
  categories: { padding: 20, paddingBottom: 36, gap: 16 },
});
