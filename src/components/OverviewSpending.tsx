import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { categoryTotals } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import { useLedgerTheme } from "./ledger-ui";
import { CategoryBadge, Icon, type IconName } from "./ui";

type SpendingGroup = { id: string; label: string; color: string; total: number; icon: IconName };
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const chartSize = 158;
const chartRadius = chartSize / 2;

export function OverviewSpending({ expenses, total }: { expenses: ReturnType<typeof categoryTotals>; total: number }) {
  const { c, d } = useLedgerTheme();
  const [expanded, setExpanded] = useState(false);
  const groups: SpendingGroup[] = expenses.slice(0, 4);
  const rest = expenses.slice(4).reduce((sum, category) => sum + category.total, 0);
  if (rest > 0) groups.push({ id: "remaining", label: "Demais categorias", color: c.muted, total: rest, icon: "ellipsis-horizontal" });

  return (
    <View style={d.panel}>
      <View style={{ gap: 3 }}>
        <Text accessibilityRole="header" style={d.heading}>Maiores gastos</Text>
        <Text style={d.muted}>Despesas pagas e pendentes</Text>
      </View>
      {total > 0 ? (
        <>
          <View style={styles.summary}>
            <View style={styles.legend}>
              {groups.map((group) => <SpendingRow key={group.id} group={group} total={total} />)}
            </View>
            <SpendingChart groups={groups} total={total} />
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
            accessibilityLabel={expanded ? "Fechar relatório de gastos" : "Ver relatório completo"}
            onPress={() => setExpanded(!expanded)}
            style={({ pressed }) => [d.chip, d.row, styles.reportButton, { opacity: pressed ? 0.7 : 1 }]}>
            <Text style={[d.label, { color: c.green }]}>{expanded ? "Fechar relatório de gastos" : "Ver relatório completo"}</Text>
            <Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} color={c.green} />
          </Pressable>
          {expanded && (
            <View style={{ borderTopColor: c.line, borderTopWidth: 1, paddingTop: 12 }}>
              <Text accessibilityRole="header" style={d.heading}>Gastos por categoria</Text>
              {expenses.map((group) => <SpendingRow key={group.id} group={group} total={total} />)}
            </View>
          )}
        </>
      ) : <Text style={d.muted}>Nenhuma despesa neste mês.</Text>}
    </View>
  );
}

function SpendingRow({ group, total }: { group: SpendingGroup; total: number }) {
  const { d } = useLedgerTheme();
  const { money } = useFinance();
  return (
    <View style={[d.row, { minHeight: 48, paddingVertical: 5, gap: 8 }]}>
      <CategoryBadge icon={group.icon} color={group.color} size={30} />
      <Text style={[d.body, d.grow]}>{group.label}</Text>
      <View style={{ alignItems: "flex-end", maxWidth: "45%" }}>
        <Text style={[d.body, d.number, { fontWeight: "600", textAlign: "right" }]}>{money(group.total)}</Text>
        <Text style={d.muted}>{percent.format(group.total / total)}</Text>
      </View>
    </View>
  );
}

export function SpendingChart({ groups, total, label = "Distribuição dos gastos do mês" }: {
  groups: readonly Pick<SpendingGroup, "color" | "total">[]; total: number; label?: string;
}) {
  const { c, d } = useLedgerTheme();
  const { money } = useFinance();
  const arcs: { color: string; start: number; angle: number }[] = [];
  let start = 0;
  // The last slice is the background. Rotating a clipped semicircle draws at most 180° per pass.
  for (const group of groups.slice(0, -1)) {
    const angle = group.total / total * 360;
    arcs.push({ color: group.color, start, angle: Math.min(angle, 180) });
    if (angle > 180) arcs.push({ color: group.color, start: start + 180, angle: angle - 180 });
    start += angle;
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}. Total de ${money(total)}.`}
      style={[styles.chart, { backgroundColor: groups.at(-1)?.color ?? c.inset }]}>
      {arcs.map((arc) => (
        <View key={arc.start} style={[styles.circle, { transform: [{ rotate: `${arc.start}deg` }] }]}>
          <View style={styles.halfClip}>
            <View style={[styles.rotator, { transform: [{ rotate: `${arc.angle}deg` }] }]}>
              <View style={[styles.coloredHalf, { backgroundColor: arc.color }]} />
            </View>
          </View>
        </View>
      ))}
      <View style={[styles.chartCenter, { backgroundColor: c.surface }]}>
        <Text style={d.muted}>Total</Text>
        <Text style={[d.label, d.number, { color: c.text, textAlign: "center", fontWeight: "700" }]}>{money(total)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 16 },
  legend: { flexGrow: 1, flexBasis: 190 },
  reportButton: { alignSelf: "flex-end", gap: 7 },
  chart: { width: chartSize, height: chartSize, borderRadius: chartRadius, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  circle: { width: chartSize, height: chartSize, position: "absolute", top: 0, left: 0 },
  halfClip: { width: chartRadius, height: chartSize, overflow: "hidden", position: "absolute", right: 0 },
  rotator: { width: chartSize, height: chartSize, position: "absolute", right: 0 },
  coloredHalf: { width: chartRadius, height: chartSize },
  chartCenter: { width: chartSize - 38, height: chartSize - 38, borderRadius: chartRadius - 19,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
});
