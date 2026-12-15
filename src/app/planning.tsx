import { router } from "expo-router";
import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { LedgerIconButton, LedgerMonthPicker, LedgerSelect } from "../components/ledger-ui";
import { AmountLine, BudgetRows } from "../components/PlanningCards";
import { Button, confirmAction, ErrorMessage, Field, FormScreen, SectionHeader } from "../components/ui";
import { categoryLabel, isCategoryArchived } from "../lib/categories";
import { displayDate, isISODate, moneyInput, parseMoney, shiftMonth } from "../lib/finance";
import { copyBudgets, effectiveBudgets, fixedCosts, replaceBudget } from "../lib/planning";
import { defaults, frequencies, levels, titles } from "../lib/preferences";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import type { BudgetAlert, Planning, Transaction } from "../types";

function toggle<T>(values: T[], v: T) {
  return values.includes(v) ? values.filter(item => item !== v) : [...values, v];
}

function BudgetEditor({ save }: { save: (plan: Planning) => void }) {
  const { data, month, money } = useFinance();
  const { styles: s } = useTheme();
  const p = data.settings.planning ?? defaults;
  const options = data.categories.filter(c => c.type === "expense" && !isCategoryArchived(c, data.categories))
    .map(c => ({ value: c.id, label: categoryLabel(c, data.categories) }));
  const [category, setCategory] = useState(options[0]?.value ?? "");
  const budgets = effectiveBudgets(p, month);
  const selected = budgets.find(b => b.category === category);
  const [limit, setLimit] = useState(selected ? moneyInput(selected.limit) : "");
  const [repeat, setRepeat] = useState(selected?.repeat ?? false);
  const [alerts, setAlerts] = useState<BudgetAlert[]>(selected?.alerts ?? levels);
  const [source, setSource] = useState(shiftMonth(month, -1));
  const amount = parseMoney(limit);
  const total = budgets.reduce((sum,b) => sum + b.limit, 0);
  return <>
    <View style={s.card}>
      <LedgerSelect label="Categoria" options={options} value={category} onChange={v => {
        setCategory(v);
        const b = budgets.find(item => item.category === v);
        setLimit(b ? moneyInput(b.limit) : "");
        setRepeat(b?.repeat ?? false);
        setAlerts(b?.alerts ?? levels);
      }} />
      <Field label="Limite (R$)" keyboardType="decimal-pad" value={limit} onChangeText={setLimit}
        hint="Use zero para remover. Categorias e subcategorias têm limites independentes." />
      <View style={s.between}><Text style={s.body}>Repetir nos próximos meses</Text>
        <Switch accessibilityLabel="Repetir limite" value={repeat} onValueChange={setRepeat} /></View>
      <Text style={s.label}>Alertas de consumo</Text>
      <View style={[s.row, { flexWrap: "wrap" }]}>{levels.map(v =>
        <Button key={v} title={v === 101 ? "Excesso" : v + "%"} icon={alerts.includes(v) ? "checkmark" : undefined}
          secondary={!alerts.includes(v)} onPress={() => setAlerts(toggle(alerts,v))} />)}</View>
      <Button title="Salvar limite" disabled={amount === null || !category}
        onPress={() => amount !== null && save(replaceBudget(p, { category, month, limit: amount, repeat, alerts }))} />
      <AmountLine label="Total distribuído" cents={total} />
      {!!data.settings.monthlyBudgetCents && <Text style={s.label}>Limite geral {money(data.settings.monthlyBudgetCents)} · saldo a distribuir {money(data.settings.monthlyBudgetCents - total)}</Text>}
    </View>
    <BudgetRows details />
    <View style={s.card}>
      <Field label="Copiar de (AAAA-MM)" value={source} onChangeText={setSource} maxLength={7} />
      <Button title={"Copiar para " + month} disabled={!isISODate(source + "-01") || source === month || !effectiveBudgets(p,source).length}
        secondary onPress={() => confirmAction("Copiar limites?", "Os limites das mesmas categorias no destino serão substituídos para este mês.", "Copiar",
          () => save(copyBudgets(p, source, month)))} />
    </View>
  </>;
}

function FixedPanel() {
  const { data, today, month, manageSeries, money } = useFinance();
  const { styles: s } = useTheme();
  const [error, setError] = useState("");
  const costs = fixedCosts(data, month);
  const subscriptions = fixedCosts(data, month, true);
  const series = new Map<string, Transaction>();
  for (const t of [...data.transactions, ...data.paused ?? []]) {
    if (t.occurrence?.kind !== "fixed" || t.status !== "pending" || t.date < today) continue;
    const id = t.occurrence.seriesId;
    if (!series.has(id) || series.get(id)!.date > t.date) series.set(id,t);
  }
  const suspended = new Set(data.paused?.map(t => t.occurrence?.seriesId));
  for (const r of data.rules ?? []) {
    if (r.paused) suspended.add(r.id);
    if (!series.has(r.id)) series.set(r.id, r.template);
  }
  const change = (id: string, action: "pause" | "resume" | "cancel") =>
    manageSeries(id, action).then(() => setError("")).catch(e => setError(e.message));
  return <>
    <View style={s.card}>
      <AmountLine label="Fixas no mês" cents={costs.monthly} />
      <AmountLine label="Fixas em 12 meses" cents={costs.annual} />
      <AmountLine label="Assinaturas no mês" cents={subscriptions.monthly} />
      <AmountLine label="Assinaturas em 12 meses" cents={subscriptions.annual} />
      <Text style={s.label}>Período a partir do mês selecionado. Assinaturas incluem a categoria Assinaturas e serviços e podem integrar as fixas.</Text>
      <Text style={s.body}>{costs.share === null ? "Configure o salário para comparar com a renda." : (costs.share * 100).toFixed(1) + "% do salário em fixas"}</Text>
      <Button title="Nova despesa fixa" onPress={() => router.push("/transaction?fixed=1")} />
    </View>
    <ErrorMessage text={error} />
    <Text style={s.sectionTitle}>Séries a partir de hoje</Text>
    {!series.size && <Text style={s.label}>Nenhuma série futura. Escolha Fixo ao cadastrar um lançamento.</Text>}
    {[...series].map(([id,t]) => <View style={s.card} key={id}>
      <SectionHeader title={t.description} action={suspended.has(id) || !t.occurrence ? undefined : "Editar"}
        onPress={() => router.push({ pathname: "/transaction", params: { id: t.id } })} />
      <Text style={s.body}>{suspended.has(id) ? "Pausada" : t.occurrence ? displayDate(t.date) : "Ativa"} · {money(t.amountCents)}</Text>
      {t.occurrence?.frequency && <Text style={s.label}>{frequencies[t.occurrence.frequency]} · início {displayDate(t.occurrence.contractStart ?? t.date)}</Text>}
      <View style={[s.row, { flexWrap: "wrap" }]}>
        <Button secondary title={suspended.has(id) ? "Retomar" : "Pausar"} onPress={() => void change(id,suspended.has(id) ? "resume" : "pause")} />
        <Button secondary title="Cancelar série" onPress={() => confirmAction("Cancelar série?", "As pendências de hoje em diante serão removidas. Pagamentos e atrasados serão preservados.", "Cancelar série", () => void change(id,"cancel"))} />
      </View>
    </View>)}
  </>;
}

export default function PlanningForm() {
  const { data, updateSettings, month } = useFinance();
  const { styles: s } = useTheme();
  const p = data.settings.planning ?? defaults;
  const [tab, setTab] = useState("budget");
  const [margin, setMargin] = useState(moneyInput(p.margin));
  const [day, setDay] = useState(String(p.referenceDay));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function save(planning: Planning) {
    setNotice(""); setError("");
    try { await updateSettings({ planning }); setNotice("Preferências salvas."); }
    catch { setError("Não foi possível salvar. Confira os dados e tente novamente."); }
  }
  return <FormScreen title="Planejamento" subtitle="Organize os limites, os compromissos e a tela inicial.">
    <LedgerSelect label="Ajustar" options={[{ value: "budget", label: "Orçamentos por categoria" },
      { value: "fixed", label: "Fixas e assinaturas" }, { value: "home", label: "Valor livre e tela inicial" }]}
      value={tab} onChange={v => { setTab(v); setNotice(""); setError(""); }} />
    {tab !== "home" && <LedgerMonthPicker />}
    <ErrorMessage text={error} />
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.label}>{notice}</Text>}
    {tab === "budget" ? <BudgetEditor key={month} save={save} /> : tab === "fixed" ? <FixedPanel /> : <>
      <Field label="Margem de segurança (R$)" value={margin} keyboardType="decimal-pad" onChangeText={setMargin} />
      {!data.settings.monthlySalaryCents && <Field label="Dia de referência mensal (1 a 31)" keyboardType="number-pad" maxLength={2} value={day} onChangeText={setDay} />}
      <Button title="Salvar cálculo" onPress={() => {
        const cents = parseMoney(margin);
        if (cents === null || !/^\d{1,2}$/.test(day) || +day < 1 || +day > 31) return setError("Revise a margem e o dia de referência.");
        void save({ ...p, margin: cents, referenceDay: +day });
      }} />
      <Text style={s.sectionTitle}>Cartões da tela inicial</Text>
      {p.order.map((id,i) => <View key={id} style={s.row}>
        <Switch accessibilityLabel={titles[id]} value={!p.hidden.includes(id)} onValueChange={() => void save({ ...p, hidden: toggle(p.hidden,id) })} />
        <Text style={[s.body, s.grow]}>{titles[id]}</Text>
        {([-1,1] as const).map(delta => <LedgerIconButton key={delta} icon={delta < 0 ? "arrow-up" : "arrow-down"}
          label={(delta < 0 ? "Subir " : "Descer ") + titles[id]} disabled={!p.order[i+delta]} onPress={() => {
            const order = [...p.order];
            order.splice(i,1);
            order.splice(i+delta,0,id);
            void save({ ...p, order });
          }} />)}
      </View>)}
    </>}
  </FormScreen>;
}
