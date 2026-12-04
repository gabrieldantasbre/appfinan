import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { nextWeekday, isAppointmentTime, repeatOptions } from "../lib/appointments";
import { shiftDate } from "../lib/dates";
import { displayDate, isISODate, maskDate, parseDate } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import type { Appointment, AppointmentRepeat } from "../types";
import { AgendaSheet } from "./AgendaSheet";
import { LedgerButton, LedgerError, LedgerField, useLedgerTheme } from "./ledger-ui";
import { confirmAction } from "./ui";

export function AppointmentEditor({ initialDate, initialTitle = "", appointment, occurrence, onClose, onSaved }: {
  initialDate: string; initialTitle?: string; appointment?: Appointment; occurrence?: string;
  onClose: () => void; onSaved: (date: string) => void;
}) {
  const { c, d } = useLedgerTheme();
  const { today, saveAppointment, setAppointmentCompleted, deleteAppointment } = useFinance();
  const [title, setTitle] = useState(appointment?.title ?? initialTitle);
  const [location, setLocation] = useState(appointment?.location ?? "");
  const [date, setDate] = useState(displayDate(appointment?.date ?? initialDate));
  const [time, setTime] = useState(appointment?.time ?? "09:00");
  const [repeat, setRepeat] = useState<AppointmentRepeat>(appointment?.repeat ?? "none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const completed = Boolean(occurrence && appointment?.completedDates.includes(occurrence));

  async function run(action: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o compromisso."); }
    finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function save() {
    const iso = parseDate(date);
    if (!title.trim()) return setError("Informe o nome do compromisso.");
    if (!iso) return setError("Informe uma data válida no formato DD/MM/AAAA.");
    if (time && !isAppointmentTime(time)) return setError("Informe uma hora válida no formato HH:MM.");
    void run(async () => {
      await saveAppointment({ title, location, date: iso, time, repeat }, appointment?.id);
      const dateChanged = appointment?.date !== iso || appointment.repeat !== repeat;
      onSaved(dateChanged ? iso : occurrence ?? iso);
    });
  }

  function close() {
    if (!saving.current) onClose();
  }

  return (
    <AgendaSheet title={appointment ? "Editar compromisso" : "Novo compromisso"} onClose={close}
      footer={<View style={[d.row, { justifyContent: "flex-end", flexWrap: "wrap" }]}>
        <LedgerButton title="Cancelar" outline disabled={busy} onPress={close} />
        <LedgerButton title="Salvar compromisso" busy={busy} onPress={save} />
      </View>}>
      {appointment?.repeat !== undefined && appointment.repeat !== "none" && occurrence && (
        <Text style={d.muted}>Ocorrência de {displayDate(occurrence)}. Alterações nos campos se aplicam à série.</Text>
      )}
      <LedgerField label="O que é" placeholder="Ex.: Dentista" value={title} maxLength={100} onChangeText={setTitle}
        style={{ borderColor: c.green }} />
      <LedgerField label="Local (opcional)" value={location} maxLength={300} placeholder="Endereço ou link da reunião"
        onChangeText={setLocation} />
      <View style={[d.row, { alignItems: "flex-start", flexWrap: "wrap" }]}>
        <View style={[d.grow, { minWidth: 112 }]}>
          <LedgerField label={repeat === "none" ? "Data" : "Data inicial"} value={date} placeholder="DD/MM/AAAA"
            onChangeText={(value) => setDate(maskDate(value))} maxLength={10} keyboardType="number-pad" />
        </View>
        <View style={[d.grow, { minWidth: 112 }]}>
          <LedgerField label="Hora (opcional)" value={time} placeholder="HH:MM" maxLength={5} keyboardType="number-pad"
            onChangeText={(value) => {
              const digits = value.replace(/\D/g, "").slice(0, 4);
              setTime(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
            }} />
        </View>
      </View>
      <View style={[d.row, { flexWrap: "wrap", gap: 8 }]}>
        {[{ title: "Hoje", iso: today }, { title: "Amanhã", iso: shiftDate(today, 1) },
          { title: "Próx. segunda", iso: nextWeekday(today, 1) }].filter((option) => isISODate(option.iso)).map((option) => {
          const selected = option.iso === parseDate(date);
          return (
            <Pressable key={option.title} accessibilityRole="button" accessibilityState={{ selected }}
              onPress={() => setDate(displayDate(option.iso))} style={[d.chip, selected && d.activeChip, { borderRadius: 24 }]}>
              <Text style={[d.body, { fontSize: 13 }]}>{option.title}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={d.label}>Repetir</Text>
      <View style={[d.row, { flexWrap: "wrap", gap: 8 }]}>
        {(Object.keys(repeatOptions) as AppointmentRepeat[]).map((value) => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: repeat === value }}
            onPress={() => setRepeat(value)} style={[d.chip, repeat === value && d.activeChip, { borderRadius: 24 }]}>
            <Text style={[d.body, { fontSize: 13 }]}>{repeatOptions[value]}</Text>
          </Pressable>
        ))}
      </View>
      {appointment && occurrence && (
        <LedgerButton title={completed ? "Reabrir compromisso" : "Marcar como concluído"} outline
          disabled={busy} onPress={() => void run(async () => {
            await setAppointmentCompleted(appointment.id, occurrence, !completed);
            onClose();
          })} />
      )}
      {appointment && (
        <Pressable accessibilityRole="button" disabled={busy} style={{ minHeight: 44, justifyContent: "center" }}
          onPress={() => confirmAction("Excluir compromisso?",
            appointment.repeat === "none" ? "O compromisso será removido da Agenda." : "Todas as ocorrências da série serão removidas da Agenda.",
            "Excluir", () => void run(async () => { await deleteAppointment(appointment.id); onClose(); }))}>
          <Text style={[d.body, { color: c.red }]}>{appointment.repeat === "none" ? "Excluir compromisso" : "Excluir série"}</Text>
        </Pressable>
      )}
      <LedgerError text={error} />
    </AgendaSheet>
  );
}
