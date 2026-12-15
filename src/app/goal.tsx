import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  Button,
  confirmAction,
  EmptyState,
  ErrorMessage,
  Field,
  FormScreen,
} from "../components/ui";
import { LedgerSelect } from "../components/ledger-ui";
import type { Goal } from "../types";
import { goalColors, goalIcons, contributions, goalForecast } from "../lib/goals";
import { displayDate, parseDate, maskDate, moneyInput, newId, parseMoney } from "../lib/finance";
import { goalProgress } from "../lib/investments";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";

export default function GoalForm() {
  const { colors, styles: s } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveGoal, deleteGoal, money, portfolio, today } = useFinance();
  const existing = data.goals.find((goal) => goal.id === id);
  const progress = existing && goalProgress(data.investments, portfolio.vaultBalances, existing);
  const linked = progress?.vault;
  const [name, setName] = useState(existing?.name ?? "");
  const [target, setTarget] = useState(
    existing ? moneyInput(existing.targetCents) : "",
  );
  const [saved, setSaved] = useState(
    existing ? moneyInput(existing.savedCents) : "0,00",
  );
  const [date, setDate] = useState(existing?.targetDate ? displayDate(existing.targetDate) : "");
  const [monthly, setMonthly] = useState(moneyInput(existing?.monthly ?? 0));
  const [protect, setProtect] = useState(existing?.protect ?? false);
  const [account, setAccount] = useState(existing?.accountId ?? "");
  const [priority, setPriority] = useState(existing?.priority ?? "Média");
  const [icon, setIcon] = useState(existing?.icon ?? "flag-outline");
  const [color, setColor] = useState(existing?.color ?? "green");
  const [simulation, setSimulation] = useState("");
  const forecast = goalForecast({ id: "", name, targetCents: parseMoney(target) ?? 0, savedCents: 0,
    targetDate: parseDate(date) ?? undefined }, linked ? progress.savedCents : parseMoney(saved) ?? 0, today,
    parseMoney(simulation || monthly) ?? 0);
  const history = existing ? contributions(existing, data.investments, today) : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const targetCents = parseMoney(target);
    if (!name.trim()) return setError("Dê um nome à sua meta.");
    if (targetCents === null || targetCents <= 0)
      return setError("O valor da meta precisa ser maior que zero.");
    const savedCents = linked ? Math.min(existing!.savedCents, targetCents) : parseMoney(saved);
    if (savedCents === null)
      return setError("Informe um valor reservado válido, como 250,00.");
    if (savedCents > targetCents)
      return setError(
        "O valor reservado deve ser menor ou igual ao objetivo. Você pode aumentar o valor da meta.",
      );
    const contribution = parseMoney(monthly || "0");
    if (date && !parseDate(date)) return setError("Informe uma data válida ou deixe em branco.");
    if (contribution === null) return setError("Confira a contribuição mensal.");
    setBusy(true);
    setError("");
    try {
      await saveGoal({
        id: existing?.id ?? newId(),
        name: name.trim(),
        targetCents,
        savedCents, icon, color, priority, monthly: contribution, protect: !linked && protect,
        ...(date && { targetDate: parseDate(date)! }), ...(!linked && account && { accountId: account }),
      });
      router.back();
    } catch {
      setError("Não foi possível salvar a meta. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing) return;
    setBusy(true);
    try {
      await deleteGoal(existing.id);
      router.back();
    } catch {
      setError("Não foi possível excluir a meta. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={existing ? "Cuidar do seu plano" : "Um novo plano"}
      subtitle="Defina seu objetivo e acompanhe cada conquista."
    >
      {id && !existing ? (
        <EmptyState
          icon="flag-outline"
          title="Meta não encontrada"
          description="Volte às metas para escolher outro plano."
        />
      ) : (
        <>
          <Field
            label="Nome da meta"
            placeholder="Ex.: reserva de emergência"
            value={name}
            onChangeText={setName}
            maxLength={60}
          />
          <Field
            label="Quanto quer juntar (R$)"
            placeholder="0,00"
            keyboardType="decimal-pad"
            value={target}
            onChangeText={setTarget}
            maxLength={18}
          />
          <Field
            label="Quanto já reservou (R$)"
            placeholder="0,00"
            keyboardType="decimal-pad"
            value={linked ? money(progress.savedCents) : saved}
            onChangeText={setSaved}
            editable={!linked}
            maxLength={18}
            hint={linked ? `Saldo atualizado pelo cofre ${linked.name}.` : "Atualize este valor conforme guardar dinheiro."}
          />
          <LedgerSelect label="Ícone" options={Object.entries(goalIcons).map(([value,label]) => ({value,label}))}
            value={icon} onChange={v => setIcon(v as NonNullable<Goal["icon"]>)} />
          <LedgerSelect label="Cor" options={Object.entries(goalColors).map(([value,label]) => ({value,label}))}
            value={color} onChange={v => setColor(v as NonNullable<Goal["color"]>)} />
          <LedgerSelect label="Prioridade" options={["Alta","Média","Baixa"].map(value => ({value,label:value}))}
            value={priority} onChange={v => setPriority(v as NonNullable<Goal["priority"]>)} />
          <Field label="Prazo (opcional)" value={date} placeholder="DD/MM/AAAA" keyboardType="number-pad" onChangeText={v => setDate(maskDate(v))} />
          <Field label="Contribuição mensal (R$)" keyboardType="decimal-pad" value={monthly} onChangeText={setMonthly} />
          {!linked && <>
            <LedgerSelect label="Conta da reserva" value={account} onChange={setAccount}
              options={[{ value:"", label:"Saldo geral" }, ...data.accounts.map(a => ({ value:a.id,label:a.name }))]} />
            <View style={s.row}><Switch accessibilityLabel="Proteger reserva" value={protect} onValueChange={setProtect} />
              <Text style={[s.body,s.grow]}>Descontar a reserva do valor livre se estiver no saldo geral</Text></View>
          </>}
          <View style={s.card}>
            <Text style={s.sectionTitle}>Simular prazo</Text>
            <Field label="Outra contribuição mensal (não será salva)" value={simulation} placeholder="0,00"
              keyboardType="decimal-pad" onChangeText={setSimulation} />
            <Text style={s.body}>{forecast.status} · faltam {money(forecast.remaining)}</Text>
            {forecast.months !== null && <Text style={s.body}>{forecast.months} meses {forecast.finish && "· " + displayDate(forecast.finish)}</Text>}
            {forecast.required !== null && <Text style={s.body}>Para o prazo · {money(forecast.required)} por mês</Text>}
            <Text style={s.label}>Primeiro aporte em um mês. Se o prazo for menor, reserve o restante agora.</Text>
          </View>
          {!!history.length && <Text style={s.sectionTitle}>Reservas e retiradas</Text>}
          {!linked && existing && (existing.openingSaved || !existing.history) &&
            <Text style={s.label}>Reserva anterior ao histórico · {money(existing.openingSaved ?? existing.savedCents)}</Text>}
          {history.slice().reverse().map((h,i) => <Text key={i} style={s.body}>{displayDate(h.date)} · {money(h.delta)}</Text>)}
          <ErrorMessage text={error} />
          <Button
            title={existing ? "Atualizar meta" : "Criar meta"}
            icon="checkmark"
            busy={busy}
            onPress={() => void save()}
          />
          {existing && (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                confirmAction(
                  "Excluir meta?",
                  `O acompanhamento de “${existing.name}” será removido.`,
                  "Excluir",
                  () => void remove(),
                )
              }
              style={{
                minHeight: 50,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={[s.body, { color: colors.red }]}>Excluir meta</Text>
            </Pressable>
          )}
        </>
      )}
    </FormScreen>
  );
}
