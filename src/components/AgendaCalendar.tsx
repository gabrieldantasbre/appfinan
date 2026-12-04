import { Pressable, StyleSheet, Text, View } from "react-native";
import { calendarDays, type AgendaEntry } from "../lib/agenda";
import { displayDate, isISODate } from "../lib/finance";
import { useLedgerTheme } from "./ledger-ui";

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function agendaTone(entry: AgendaEntry) {
  if (entry.completed) return "muted";
  if (entry.kind === "appointment") return "blue";
  if (entry.kind === "income") return "green";
  return "warning";
}

export function AgendaCalendar({ month, today, selectedDate, entries, wide, onSelect }: {
  month: string; today: string; selectedDate: string | null; entries: ReadonlyMap<string | null, AgendaEntry[]>;
  wide: boolean; onSelect: (date: string) => void;
}) {
  const { c, d } = useLedgerTheme();
  const dates = calendarDays(month);
  return (
    <View style={[styles.grid, { borderColor: c.line, backgroundColor: c.inset }]}>
      <View style={styles.week}>
        {weekdays.map((day) => (
          <Text key={day} style={[d.muted, styles.weekday, wide && { textAlign: "left", paddingHorizontal: 12 }]}>{day}</Text>
        ))}
      </View>
      {Array.from({ length: dates.length / 7 }, (_, week) => (
        <View key={dates[7 * week]} style={[styles.week, { borderTopWidth: 1, borderColor: c.line }]}>
          {dates.slice(week * 7, week * 7 + 7).map((date, column) => {
            const items = entries.get(date) ?? [];
            const inMonth = date.startsWith(month);
            const current = date === today;
            const active = date === selectedDate;
            const valid = isISODate(date);
            const dots = [...new Set(items.map(agendaTone))];
            return (
              <Pressable key={date} accessibilityRole="button"
                accessibilityLabel={`${displayDate(date)}${current ? ", hoje" : ""}${items.length ? `, itens: ${items.length}` : ""}`}
                accessibilityState={{ selected: active }} disabled={!valid} onPress={() => onSelect(date)}
                style={({ pressed }) => [styles.cell, wide && styles.wideCell,
                  { borderColor: c.line, borderLeftWidth: column === 0 ? 0 : 1,
                    backgroundColor: active || pressed ? c.selected : current ? c.softGreen : "transparent" }]}>
                <View style={[styles.dateRow, wide && { justifyContent: "flex-start" }]}>
                  <View style={[styles.dayBadge, { backgroundColor: current ? c.primary : "transparent" }]}>
                    <Text style={[styles.day, { color: current ? c.onPrimary : inMonth ? c.text : c.muted }]}>{Number(date.slice(8))}</Text>
                  </View>
                  {current && wide && <Text style={[d.muted, { color: c.green, fontSize: 11, fontWeight: "700" }]}>Hoje</Text>}
                </View>
                {wide ? (
                  <View style={{ gap: 4, alignSelf: "stretch" }}>
                    {items.slice(0, 2).map((item) => (
                      <View key={item.id} style={[styles.event, { backgroundColor: c.surface }]}>
                        <View style={[styles.dot, { backgroundColor: c[agendaTone(item)] }]} />
                        <Text numberOfLines={1} style={[styles.preview, { color: c[agendaTone(item)] }]}>{item.title}</Text>
                      </View>
                    ))}
                    {items.length > 2 && <Text style={[d.muted, { fontSize: 11 }]}>+ {items.length - 2}</Text>}
                  </View>
                ) : (
                  <View style={styles.dots}>
                    {dots.map((tone) => <View key={tone} style={[styles.dot, { backgroundColor: c[tone] }]} />)}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { borderWidth: 1, borderRadius: 22, overflow: "hidden" },
  week: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", paddingVertical: 10, fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  cell: { flex: 1, minWidth: 0, minHeight: 51, paddingVertical: 6, alignItems: "center" },
  wideCell: { minHeight: 110, alignItems: "stretch", paddingHorizontal: 7, paddingVertical: 8, gap: 6 },
  dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  dayBadge: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  day: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dots: { flexDirection: "row", justifyContent: "center", gap: 3, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  event: { paddingHorizontal: 5, paddingVertical: 3, borderRadius: 5, flexDirection: "row", alignItems: "center", gap: 4 },
  preview: { fontSize: 11, lineHeight: 14, fontWeight: "600", flexShrink: 1 },
});
