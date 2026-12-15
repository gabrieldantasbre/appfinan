import { Pressable, Text, View } from "react-native";
import { displayDate, launchDates, maskDate, MAX_OCCURRENCES, parseDate } from "../lib/finance";
import type { LaunchInterval, LaunchPlan } from "../types";
import { LedgerField, LedgerSelect, useLedgerTheme } from "./ledger-ui";

const launchModes = [
  { value: "single", label: "Avulso" },
  { value: "fixed", label: "Fixo" },
  { value: "installment", label: "Parcelado" },
] as const;
const intervals: { value: LaunchInterval; label: string }[] = [
  { value: "monthly", label: "Mensal" },
  { value: "fortnightly", label: "A cada 15 dias" },
  { value: "weekly", label: "Semanal" },
  { value: "quarterly", label: "Trimestral" },
  { value: "semiannual", label: "Semestral" },
  { value: "yearly", label: "Anual" },
];

export interface ScheduleDraft {
  mode: LaunchPlan["kind"] | "single";
  interval: LaunchInterval;
  contractStart: string;
  endDate: string;
  installments: string;
}

export const initialSchedule: ScheduleDraft = {
  mode: "single",
  interval: "monthly",
  contractStart: "",
  endDate: "",
  installments: "",
};

export function parseSchedule(draft: ScheduleDraft): LaunchPlan | undefined {
  if (draft.mode === "single") return;
  if (draft.mode === "fixed") {
    const contractStart = draft.contractStart ? parseDate(draft.contractStart) : undefined;
    if (contractStart === null) throw new Error("Revise o início da recorrência.");
    if (!draft.endDate) return { kind: "fixed", interval: draft.interval, endDate: "", contractStart };
    const endDate = parseDate(draft.endDate);
    if (!endDate) throw new Error("Informe a data final do período em DD/MM/AAAA.");
    return { kind: "fixed", interval: draft.interval, endDate, contractStart };
  }
  const count = Number(draft.installments);
  if (!/^\d{1,3}$/.test(draft.installments) || count < 2 || count > MAX_OCCURRENCES) {
    throw new Error(`Informe de 2 a ${MAX_OCCURRENCES} parcelas.`);
  }
  return { kind: "installment", interval: draft.interval, count };
}

export function LaunchSchedule({ draft, onChange, startDate, showDates = true }: {
  draft: ScheduleDraft;
  onChange: (draft: ScheduleDraft) => void;
  startDate: string | null;
  showDates?: boolean;
}) {
  const { c, d } = useLedgerTheme();
  let dates: string[] = [];
  let scheduleError = "";
  if (startDate && draft.mode !== "single" && (draft.mode === "fixed" ? draft.endDate.length === 10 : Boolean(draft.installments))) {
    try {
      const plan = parseSchedule(draft);
      if (plan) dates = launchDates(startDate, plan);
    } catch (cause) {
      scheduleError = cause instanceof Error ? cause.message : "";
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={d.label}>Programação</Text>
      <View style={[d.row, { flexWrap: "wrap", gap: 8 }]}>
        {launchModes.map(({ value, label }) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: draft.mode === value }}
            onPress={() => onChange({ ...draft, mode: value })}
            style={[d.chip, draft.mode === value && d.activeChip]}
          >
            <Text style={[d.body, draft.mode === value && { color: c.green, fontWeight: "600" }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {draft.mode !== "single" && (
        <View style={{ gap: 12, padding: 14, borderRadius: 14, backgroundColor: c.inset }}>
          <Text style={d.heading}>Período de lançamento</Text>
          <LedgerSelect
            label="Frequência"
            options={intervals}
            value={draft.interval}
            onChange={(value) => {
              const interval = intervals.find((option) => option.value === value);
              if (interval) onChange({ ...draft, interval: interval.value });
            }}
          />
          {draft.mode === "fixed" && <LedgerField label="Início da recorrência (opcional)" keyboardType="number-pad"
            value={draft.contractStart} onChangeText={value => onChange({ ...draft, contractStart:maskDate(value) })}
            placeholder="Mesmo dia da primeira cobrança" maxLength={10} />}
          {draft.mode === "fixed" ? (
            <LedgerField
              label="Data final (opcional)"
              hint="Deixe em branco para renovar automaticamente."
              value={draft.endDate}
              onChangeText={(value) => onChange({ ...draft, endDate: maskDate(value) })}
              placeholder="DD/MM/AAAA"
              maxLength={10}
              keyboardType="number-pad"
            />
          ) : (
            <LedgerField
              label="Número de parcelas"
              value={draft.installments}
              onChangeText={(value) => onChange({ ...draft, installments: value.replace(/\D/g, "") })}
              placeholder="Ex. 6"
              maxLength={3}
              keyboardType="number-pad"
            />
          )}
          {showDates && dates.length > 0 && (
            <Text style={[d.body, { color: c.green }]} accessibilityLiveRegion="polite">
              {dates.length} {dates.length === 1 ? "lançamento" : "lançamentos"} · {displayDate(dates[0])} a {displayDate(dates[dates.length - 1])}
            </Text>
          )}
          {scheduleError ? <Text style={[d.muted, { color: c.red }]}>{scheduleError}</Text> : null}
        </View>
      )}
    </View>
  );
}
