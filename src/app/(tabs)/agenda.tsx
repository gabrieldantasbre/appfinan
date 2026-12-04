import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AgendaCalendar, agendaTone } from "../../components/AgendaCalendar";
import { AgendaInvoice } from "../../components/AgendaInvoice";
import { AgendaSheet } from "../../components/AgendaSheet";
import { AppointmentEditor } from "../../components/AppointmentEditor";
import { LedgerButton, LedgerError, LedgerIconButton, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { useNavigationLayout } from "../../components/navigation-layout";
import { Icon, openTransactionRecord, type IconName } from "../../components/ui";
import { agendaMonth, groupAgendaEntries, summarizeAgenda, type AgendaEntry } from "../../lib/agenda";
import { parseQuickAppointment } from "../../lib/appointments";
import { localDate } from "../../lib/dates";
import { monthLabel, shiftMonth } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";

const filters = [
  { id: "all", title: "Em aberto", tone: "text" },
  { id: "appointments", title: "Compromissos", tone: "blue" },
  { id: "payments", title: "Contas e faturas", tone: "warning" },
  { id: "income", title: "Receitas previstas", tone: "green" },
  { id: "completed", title: "Concluídos", tone: "muted" },
] as const;
type Filter = (typeof filters)[number]["id"];
type Panel = { kind: "new"; title?: string } | { kind: "appointment" | "invoice"; id: string } | { kind: "finance" };

const financeOptions = [
  { title: "Boleto", type: "expense", payment: "bill", icon: "barcode-outline" },
  { title: "Dívida com pessoa", type: "expense", payment: "personal-debt", icon: "person-outline" },
  { title: "Compra no cartão", type: "expense", payment: "credit", icon: "card-outline" },
  { title: "Receita prevista", type: "income", payment: "other", icon: "arrow-down-circle-outline" },
] as const;

const dateLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const shortDateLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric" });
const plural = (count: number, single: string, multiple: string) => `${count} ${count === 1 ? single : multiple}`;
const initialUppercase = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
const pageSize = 40;

function entryDetails(entry: AgendaEntry): { icon: IconName; detail: string } {
  if (entry.kind === "appointment") {
    const { time, location } = entry.appointment;
    return { icon: "calendar-outline", detail: [time, location].filter(Boolean).join(" · ") };
  }
  if (entry.kind === "invoice") return { icon: "card-outline", detail: plural(entry.purchases.length, "compra", "compras") };
  if (entry.kind === "income") return { icon: "arrow-down-circle-outline", detail: "Receita" };
  if (!entry.date) return { icon: "card-outline", detail: "Compra sem cartão vinculado" };
  if (entry.transaction.expenseKind === "bill") return { icon: "barcode-outline", detail: "Boleto" };
  if (entry.transaction.expenseKind === "personal-debt") return { icon: "person-outline", detail: "Dívida com pessoa" };
  return { icon: "receipt-outline", detail: "Despesa" };
}

export default function AgendaScreen() {
  const { c, d } = useLedgerTheme();
  const { data, today, money, saveAppointment, agendaPeriod, setAgendaPeriod } = useFinance();
  const { contentWidth: width } = useNavigationLayout();
  const wide = width >= 740;
  const narrow = width < 360;
  const month = (agendaPeriod ?? today).slice(0, 7);
  const selectedDate = agendaPeriod?.length === 10 ? agendaPeriod : null;
  const [filter, setFilter] = useState<Filter>("all");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [quick, setQuick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listLimit, setListLimit] = useState(pageSize);
  const saving = useRef(false);
  const todayMonth = today.slice(0, 7);
  const entries = useMemo(() => agendaMonth(data, month, today), [data, month, today]);
  const todayEntries = useMemo(() => (month === todayMonth ? entries : agendaMonth(data, todayMonth, today))
    .filter((item) => item.date === today), [data, entries, month, today, todayMonth]);
  const summary = summarizeAgenda(entries);
  const daily = summarizeAgenda(todayEntries);
  const filtered = useMemo(() => entries.filter((entry) => {
    if (filter === "completed") return entry.completed;
    if (entry.completed) return false;
    if (filter === "all") return true;
    if (filter === "appointments") return entry.kind === "appointment";
    if (filter === "income") return entry.kind === "income";
    return entry.kind === "payment" || entry.kind === "invoice";
  }), [entries, filter]);
  const byDate = useMemo(() => groupAgendaEntries(filtered), [filtered]);
  const listItems = selectedDate ? byDate.get(selectedDate) ?? [] : filtered;
  const listGroups = groupAgendaEntries(listItems.slice(0, listLimit));
  const activeItem = panel && (panel.kind === "invoice" || panel.kind === "appointment")
    ? entries.find((entry) => entry.id === panel.id) : undefined;
  const monthName = monthLabel(month).split(" de ")[0];

  function showPeriod(period: string) {
    setAgendaPeriod(period);
    setListLimit(pageSize);
  }

  function showAppointment(date: string) {
    setPanel(null);
    setQuick("");
    setFilter("all");
    showPeriod(date);
  }

  async function addQuick() {
    if (saving.current || !quick.trim()) return;
    Keyboard.dismiss();
    setError("");
    const draft = parseQuickAppointment(quick, today);
    if (!draft) {
      setPanel({ kind: "new", title: quick.trim() });
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      await saveAppointment({ ...draft, location: "", repeat: "none" });
      showAppointment(draft.date);
    } catch {
      setError("Não foi possível salvar o compromisso. Tente novamente.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function openEntry(entry: AgendaEntry) {
    if (entry.kind === "appointment" || entry.kind === "invoice") setPanel({ kind: entry.kind, id: entry.id });
    else openTransactionRecord(entry.transaction);
  }

  function renderEntry(entry: AgendaEntry) {
    const { icon, detail } = entryDetails(entry);
    const color = c[agendaTone(entry)];
    const overdue = !entry.completed && entry.date && entry.date < today && (entry.kind === "payment" || entry.kind === "invoice");
    const status = entry.completed ? entry.kind === "income" ? "Recebida" : entry.kind === "appointment" ? "Concluído" : "Pago"
      : overdue ? "Em atraso" : "";
    return (
      <Pressable key={entry.id} accessibilityRole="button"
        accessibilityLabel={[entry.title, detail, status, "amountCents" in entry ? money(entry.amountCents) : ""].filter(Boolean).join(", ")}
        onPress={() => openEntry(entry)}
        style={({ pressed }) => [d.row, styles.entry, { borderColor: c.line, opacity: pressed ? 0.65 : 1 }]}>
        <View style={[styles.entryIcon, { backgroundColor: c.surface }]}>
          <Icon name={icon} color={color} size={20} />
        </View>
        <View style={d.grow}>
          <Text style={[d.body, styles.entryTitle]}>{entry.title}</Text>
          {!!detail && <Text style={d.muted}>{detail}</Text>}
          {!!status && <Text style={[d.muted, { color: overdue ? c.red : c.muted }]}>{status}</Text>}
        </View>
        {"amountCents" in entry && <Text style={[d.body, d.number, { color, fontWeight: "700", maxWidth: "38%" }]}>{money(entry.amountCents)}</Text>}
        <Icon name="chevron-forward" color={c.muted} size={15} />
      </Pressable>
    );
  }

  const monthPicker = (
    <View style={[d.row, wide && styles.monthInline]}>
      <LedgerIconButton label="Mês anterior" icon="chevron-back" disabled={month <= "1900-01"} onPress={() => showPeriod(shiftMonth(month, -1))} />
      <Text accessibilityRole="header" style={[wide || narrow ? d.body : d.heading, !wide && d.grow, styles.month]}>{initialUppercase(monthLabel(month))}</Text>
      <LedgerIconButton label="Próximo mês" icon="chevron-forward" disabled={month >= "2100-12"} onPress={() => showPeriod(shiftMonth(month, 1))} />
    </View>
  );
  const addFinance = (
    <Pressable accessibilityRole="button" accessibilityLabel="Novo lançamento" onPress={() => setPanel({ kind: "finance" })}
      style={({ pressed }) => [d.row, styles.textButton, { opacity: pressed ? 0.65 : 1 }]}>
      <Icon name="add" color={c.green} size={18} />
      <Text style={[d.body, { color: c.green, fontWeight: "700" }]}>Novo lançamento</Text>
    </Pressable>
  );

  return (
    <LedgerScreen maxWidth={1160} gap={wide ? 22 : 14}>
      <View style={[d.between, styles.header]}>
        <Text accessibilityRole="header" style={[d.title, styles.title]}>Agenda</Text>
        {wide && monthPicker}
        <LedgerButton title="Novo compromisso" icon={narrow ? undefined : "add"} onPress={() => setPanel({ kind: "new" })} />
      </View>
      <View style={[d.row, styles.quick, { borderColor: c.inputLine, backgroundColor: c.inset }]}>
        {width >= 380 && <Icon name="add" color={c.green} size={21} />}
        <TextInput accessibilityLabel="Adicionar compromisso rápido" placeholder="Ex.: Dentista sexta 14h"
          placeholderTextColor={c.muted} selectionColor={c.green} value={quick} onChangeText={setQuick}
          onSubmitEditing={() => void addQuick()} returnKeyType="done" maxLength={100}
          style={[d.grow, d.body, { minHeight: 44, paddingHorizontal: 4 }]} />
        <Pressable accessibilityRole="button" disabled={!quick.trim() || busy} onPress={() => void addQuick()}
          style={({ pressed }) => [styles.add, { backgroundColor: c.primary, opacity: !quick.trim() || busy ? 0.55 : pressed ? 0.75 : 1 }]}>
          <Text style={[d.body, { color: c.onPrimary, fontSize: 13, fontWeight: "700" }]}>{busy ? "Salvando…" : "Adicionar"}</Text>
        </Pressable>
      </View>
      <LedgerError text={error} />
      <View style={[d.row, !wide && { flexWrap: "wrap", gap: 4 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          style={wide ? d.grow : { width: "100%", flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {filters.map(({ id, title, tone }) => (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }}
            onPress={() => { setFilter(id); setListLimit(pageSize); }}
              style={[d.row, styles.filter, { borderColor: filter === id ? c.green : c.line,
                backgroundColor: filter === id ? c.softGreen : c.inset }]}>
              {id !== "all" && <View style={[styles.dot, { backgroundColor: c[tone] }]} />}
              <Text style={[d.body, styles.filterText]}>{title}</Text>
              {id !== "all" && <Text style={[d.muted, d.number]}>{summary[id]}</Text>}
            </Pressable>
          ))}
        </ScrollView>
        {addFinance}
      </View>
      <View style={{ gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityHint="Mostrar o dia de hoje no calendário"
          onPress={() => { setFilter("all"); showPeriod(today); }}
          style={({ pressed }) => [styles.summary, { backgroundColor: c.inset, borderColor: c.line, opacity: pressed ? 0.75 : 1 }]}>
          <View style={d.row}>
            <Icon name="today-outline" color={c.green} size={18} />
            <Text style={[d.label, d.grow]}>Hoje · {shortDateLabel.format(localDate(today))}</Text>
          </View>
          <Text style={d.heading}>{plural(daily.appointments, "compromisso", "compromissos")} · {plural(daily.payments, "conta a pagar", "contas a pagar")}</Text>
          {daily.income > 0 && <Text style={d.muted}>{plural(daily.income, "receita prevista", "receitas previstas")} · {money(daily.incomeCents)}</Text>}
        </Pressable>
        <View style={styles.summaryRow}>
          <View style={[styles.summary, styles.total, { backgroundColor: c.inset, borderColor: c.line }]}>
            <View style={[d.row, { gap: 6 }]}>
              <Icon name="arrow-up-circle-outline" color={c.warning} size={17} />
              <Text style={[d.label, d.grow]}>A pagar{narrow ? "" : ` em ${monthName}`}</Text>
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number]}>{money(summary.payCents)}</Text>
            <Text style={d.muted}>{plural(summary.payments, "conta ou fatura", "contas e faturas")}</Text>
          </View>
          <View style={[styles.summary, styles.total, { backgroundColor: c.inset, borderColor: c.line }]}>
            <View style={[d.row, { gap: 6 }]}>
              <Icon name="arrow-down-circle-outline" color={c.green} size={17} />
              <Text style={[d.label, d.grow]}>A receber{narrow ? "" : ` em ${monthName}`}</Text>
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number]}>{money(summary.incomeCents)}</Text>
            <Text style={d.muted}>{plural(summary.income, "receita prevista", "receitas previstas")}</Text>
          </View>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {!wide && monthPicker}
        <AgendaCalendar month={month} today={today} selectedDate={selectedDate} entries={byDate} wide={wide} onSelect={showPeriod} />
      </View>
      <View style={{ gap: 12 }}>
        <View style={d.between}>
          <Text accessibilityRole="header" style={d.heading}>{selectedDate ? initialUppercase(dateLabel.format(localDate(selectedDate))) : "Agenda do mês"}</Text>
          <View style={[d.row, { flexWrap: "wrap" }]}>
            {selectedDate && <Pressable accessibilityRole="button" style={styles.textButton} onPress={() => showPeriod(month)}>
              <Text style={[d.body, { color: c.green, fontWeight: "700" }]}>Ver mês</Text>
            </Pressable>}
          </View>
        </View>
        {[...listGroups].map(([date, items]) => (
          <View key={date ?? "undated"} style={[styles.group, { backgroundColor: c.inset, borderColor: c.line }]}>
            {!selectedDate && <Text style={[d.label, styles.groupLabel]}>{date ? initialUppercase(dateLabel.format(localDate(date))) : "Faturas sem dia de vencimento"}</Text>}
            {items.map(renderEntry)}
          </View>
        ))}
        {listItems.length > listLimit && <LedgerButton title="Mostrar mais" outline onPress={() => setListLimit((limit) => limit + pageSize)} />}
        {listItems.length === 0 && (
          <View style={[styles.empty, { backgroundColor: c.inset, borderColor: c.line }]}>
            <Icon name="calendar-clear-outline" color={c.green} size={21} />
            <Text style={d.muted}>{filter === "all"
              ? selectedDate ? "Nenhuma pendência para este dia." : "Nenhuma pendência para este mês."
              : "Nenhum item para este filtro."}</Text>
          </View>
        )}
      </View>
      {panel?.kind === "new" && <AppointmentEditor initialDate={selectedDate ?? (month === todayMonth ? today : `${month}-01`)}
        initialTitle={panel.title} onClose={() => setPanel(null)} onSaved={showAppointment} />}
      {activeItem?.kind === "appointment" && <AppointmentEditor initialDate={activeItem.date} appointment={activeItem.appointment}
        occurrence={activeItem.date} onClose={() => setPanel(null)} onSaved={(date) => { setPanel(null); showPeriod(date); }} />}
      {activeItem?.kind === "invoice" && <AgendaInvoice invoice={activeItem} onClose={() => setPanel(null)} />}
      {panel?.kind === "finance" && (
        <AgendaSheet title="Novo lançamento" onClose={() => setPanel(null)}>
          {financeOptions.map(({ type, title, payment, icon }) => (
            <Pressable key={title} accessibilityRole="button" accessibilityLabel={title}
              onPress={() => {
                const date = selectedDate ?? (month === todayMonth ? today : `${month}-01`);
                setPanel(null);
                setFilter("all");
                setListLimit(pageSize);
                router.push({ pathname: "/transaction", params: { type, payment, date, pending: "1" } });
              }} style={[d.row, styles.entry, { borderColor: c.line }]}>
              <Icon name={icon} color={c.green} size={22} />
              <Text style={[d.body, d.grow]}>{title}</Text>
              <Icon name="chevron-forward" color={c.muted} size={15} />
            </Pressable>
          ))}
        </AgendaSheet>
      )}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8 },
  title: { fontSize: 30, lineHeight: 38, letterSpacing: -0.8 },
  quick: { borderWidth: 1, borderRadius: 17, padding: 5, paddingLeft: 12, gap: 7 },
  add: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 12 },
  filter: { gap: 6, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderRadius: 24 },
  filterText: { fontSize: 13, fontWeight: "600" },
  dot: { width: 7, height: 7, borderRadius: 4 },
  summary: { padding: 13, gap: 4, borderWidth: 1, borderRadius: 18 },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  total: { flex: 1, minWidth: 126 },
  monthInline: { flex: 1, gap: 8, marginLeft: 18 },
  month: { textAlign: "center", fontWeight: "700" },
  group: { borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  groupLabel: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 5, fontWeight: "700" },
  entry: { padding: 12, minHeight: 52, borderBottomWidth: 1, gap: 8 },
  entryIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  entryTitle: { fontWeight: "700" },
  empty: { padding: 16, borderWidth: 1, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 10 },
  textButton: { minHeight: 44, paddingHorizontal: 5, justifyContent: "center" },
});
