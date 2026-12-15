import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import { available, budgetSummary, dueDate, upcoming } from "../lib/planning";
import { displayDate } from "../lib/finance";
import { shiftDate } from "../lib/dates";
import { goalProgress } from "../lib/investments";
import { Progress, SectionHeader } from "./ui";

export function AmountLine({ label, cents }: { label: string; cents: number }) {
  const { money } = useFinance();
  const { styles: s, colors } = useTheme();
  return <View style={s.between}>
    <Text style={[s.label, s.grow]}>{label}</Text>
    <Text style={[s.body, s.number, cents < 0 && { color: colors.red }]}>{money(cents)}</Text>
  </View>;
}

export function FreeCard() {
  const { data, today, money } = useFinance();
  const { colors: c, styles: s } = useTheme();
  const [open, setOpen] = useState(false);
  const f = useMemo(() => available(data, today), [data, today]);
  return <View style={s.card}>
    <SectionHeader title={data.settings.monthlySalaryCents ? "Livre até o salário" : "Livre até a referência"}
      action={open ? "Recolher" : "Ver cálculo"} onPress={() => setOpen(!open)} />
    <Text style={[s.title, s.number, { color: f.free < 0 ? c.red : c.green }]}>{f.free < 0 && "Déficit · "}{money(Math.abs(f.free))}</Text>
    <Text style={s.body}>{f.days} dias até {displayDate(f.until)}{f.free >= 0 ? " · cerca de " + money(f.daily) + " por dia" : ""}</Text>
    {f.unassigned > 0 && <Text style={s.label}>Fora do cálculo · {money(f.unassigned)} sem conta vinculada.</Text>}
    {open && <>
      <AmountLine label="Saldo incluído" cents={f.balance} />
      <AmountLine label="Contas" cents={-f.bills} />
      <AmountLine label="Faturas" cents={-f.invoices} />
      <AmountLine label="Transferências e aportes" cents={-f.transfers} />
      <AmountLine label="Metas protegidas" cents={-f.protectedCents} />
      <AmountLine label="Margem de segurança" cents={-f.margin} />
      <Text style={s.label}>Inclui vencidos ({money(f.overdue)}) e o dia de referência. Não antecipa receitas. Crédito sem vencimento usa o primeiro dia do mês seguinte.</Text>
      {f.entries.map(t => <AmountLine key={t.id} label={displayDate(dueDate(t)) + " · " + t.description} cents={t.amountCents} />)}
    </>}
  </View>;
}

export function DueCard() {
  const { data, today } = useFinance();
  const { styles: s } = useTheme();
  const entries = upcoming(data, today, shiftDate(today, 30));
  const open = data.transactions.reduce((sum,t) => sum + (t.paymentMethod === "credit" && t.status === "pending" ? t.amountCents : 0), 0);
  return <View style={s.card}>
    <SectionHeader title="Vencimentos" action="Agenda" onPress={() => router.navigate("/agenda")} />
    <AmountLine label="Faturas em aberto · todos os meses" cents={open} />
    {entries.length ? entries.slice(0,3).map((e,i) => <AmountLine key={i} label={displayDate(e.date).slice(0,5) + " · " + e.name} cents={e.cents} />)
      : <Text style={s.label}>Sem vencimentos nos próximos 30 dias.</Text>}
  </View>;
}

export function GoalsSummary() {
  const { data, portfolio, money } = useFinance();
  const { styles: s } = useTheme();
  return <View style={s.card}>
    <SectionHeader title="Metas" action="Ver metas" onPress={() => router.navigate("/goals")} />
    {data.goals.slice(0,3).map(g => {
      const { savedCents } = goalProgress(data.investments, portfolio.vaultBalances, g);
      return <View key={g.id} style={{ gap: 6 }}>
        <Text style={s.body}>{g.name} · {money(savedCents)} de {money(g.targetCents)}</Text>
        {!data.settings.hideAmounts && <Progress value={savedCents / g.targetCents} />}
      </View>;
    })}
    {!data.goals.length && <Text style={s.label}>Crie uma meta para acompanhar suas reservas.</Text>}
  </View>;
}

export function BudgetRows({ details = false }: { details?: boolean }) {
  const { data, month, money } = useFinance();
  const { colors: c, styles: s } = useTheme();
  const rows = useMemo(() => budgetSummary(data, month).sort((a,b) => b.ratio - a.ratio), [data, month]);
  const [history, setHistory] = useState("");
  return <View style={s.card}>
    <SectionHeader title="Orçamentos" action={details ? undefined : "Ajustar"} onPress={() => router.push("/planning")} />
    {!rows.length && <Text style={s.label}>Defina um limite para cada categoria que deseja acompanhar.</Text>}
    {rows.slice(0, details ? rows.length : 3).map(b => {
      const color = b.ratio >= 1 ? c.red : b.ratio >= 0.8 ? c.warning : c.green;
      return <View key={b.category} style={{ gap: 7 }}>
        <SectionHeader title={b.name} action={details ? history === b.category ? "Fechar" : "Histórico" : undefined}
          onPress={() => setHistory(history === b.category ? "" : b.category)} />
        {!data.settings.hideAmounts && <Progress value={b.ratio} color={color} />}
        <Text style={[s.body, { color }]}>{b.alert ? "⚠ " : ""}{!data.settings.hideAmounts && Math.floor(b.ratio * 100) + "% · "} {money(b.used)} de {money(b.limit)}</Text>
        <Text style={s.label}>{b.remaining < 0 ? "Excesso" : "Restam"} {money(Math.abs(b.remaining))} · {!data.settings.hideAmounts && b.change > 0 ? "+" : ""}{money(b.change)} vs. anterior</Text>
        {details && history === b.category && b.history.map(h => <AmountLine key={h.month} label={h.month} cents={h.cents} />)}
      </View>;
    })}
  </View>;
}
