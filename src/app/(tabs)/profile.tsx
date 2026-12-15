import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  Button,
  confirmAction,
  ErrorMessage,
  Field,
  Icon,
  Screen,
} from "../../components/ui";
import { moneyInput, parseMoney } from "../../lib/finance";
import { canImportLegacy, isEmptyProfile } from "../../lib/storage";
import { useAuth } from "../../state/AuthProvider";
import { useFinance } from "../../state/FinanceProvider";
import { PageHeading } from "../../components/PageHeading";
import { useTheme } from "../../theme";
import type { FinanceData } from "../../types";

const profileSettingKeys = [
  "name",
  "monthlyBudgetCents",
  "hideAmounts",
  "monthlySalaryCents",
  "salaryDay",
  "salaryAccountId",
] as const satisfies readonly (keyof FinanceData["settings"])[];

function formValues(settings: FinanceData["settings"]) {
  return {
    source: settings,
    name: settings.name,
    budget: settings.monthlyBudgetCents
      ? moneyInput(settings.monthlyBudgetCents)
      : "",
    hidden: settings.hideAmounts,
    salary: settings.monthlySalaryCents ? moneyInput(settings.monthlySalaryCents) : "",
    salaryDay: String(settings.salaryDay),
    salaryAccountId: settings.salaryAccountId,
  };
}

export default function ProfileScreen() {
  const { colors, styles: s } = useTheme();
  const { data, updateSettings, importLegacyData, demo } = useFinance();
  const { session, logout } = useAuth();
  const profileId = session?.user.id;
  const empty = Boolean(profileId) && !demo && isEmptyProfile(data);
  const [migrationProfile, setMigrationProfile] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState("");

  useEffect(() => {
    if (!profileId || !empty) return;
    let active = true;
    void canImportLegacy(profileId).then((available) => {
      if (active) setMigrationProfile(available ? profileId : null);
    }).catch(() => {
      if (active) setMigrationProfile(null);
    });
    return () => { active = false; };
  }, [profileId, empty]);

  async function runAccountAction(action: () => Promise<void>) {
    setAccountBusy(true);
    setAccountError("");
    try {
      await action();
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente.");
    } finally { setAccountBusy(false); }
  }
  const [draft, setDraft] = useState(() => formValues(data.settings));
  let activeDraft = draft;
  if (profileSettingKeys.some((key) => draft.source[key] !== data.settings[key])) {
    activeDraft = formValues(data.settings);
    setDraft(activeDraft);
  }
  const { name, budget, hidden, salary, salaryDay, salaryAccountId } = activeDraft;
  const setName = (name: string) => setDraft({ ...activeDraft, name });
  const setBudget = (budget: string) => setDraft({ ...activeDraft, budget });
  const setHidden = (hidden: boolean) => setDraft({ ...activeDraft, hidden });
  const setSalary = (salary: string) => setDraft({ ...activeDraft, salary });
  const setSalaryDay = (salaryDay: string) => setDraft({ ...activeDraft, salaryDay });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function saveSettings() {
    const cents = budget.trim() === "" ? 0 : parseMoney(budget);
    if (cents === null)
      return setError("Informe um limite válido, como 2500,00.");
    const salaryCents = salary.trim() === "" ? 0 : parseMoney(salary);
    if (salaryCents === null)
      return setError("Informe um salário válido, como 3500,00.");
    if (salaryCents > 0 && (!/^\d{1,2}$/.test(salaryDay) || Number(salaryDay) < 1 || Number(salaryDay) > 31))
      return setError("Escolha um dia de recebimento entre 1 e 31.");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await updateSettings({
        name: name.trim(),
        monthlyBudgetCents: cents,
        hideAmounts: hidden,
        monthlySalaryCents: salaryCents,
        salaryDay: salaryCents > 0 ? Number(salaryDay) : data.settings.salaryDay,
        salaryAccountId,
      });
      setMessage("Perfil salvo.");
    } catch {
      setError("Não foi possível salvar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen maxWidth={860}>
      <PageHeading title="Perfil" subtitle="Dados pessoais, salário automático e privacidade." />
      {session ? (
        <View style={s.card}>
          <View style={s.row}>
            <Icon name="person-circle-outline" color={colors.green} />
            <Text style={s.sectionTitle}>Conta do Finan</Text>
          </View>
          <Text style={s.body}>{session.user.email}</Text>
          {empty && migrationProfile === profileId && (
            <Button title="Importar dados locais anteriores" icon="download-outline" secondary disabled={accountBusy}
              onPress={() => confirmAction(
                "Importar dados deste aparelho?",
                "Use a conta que deve receber os registros anteriores. Esta ação copia os dados financeiros para esta conta.",
                "Importar",
                () => void runAccountAction(importLegacyData),
              )} />
          )}
          <Button title="Sair da conta" icon="log-out-outline" secondary disabled={accountBusy}
            onPress={() => void runAccountAction(logout)} />
          <ErrorMessage text={accountError} />
        </View>
      ) : <Button title="Acesso à conta" icon="log-in-outline" secondary onPress={() => router.push("/login")} />}
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="person-circle-outline" color={colors.green} />
          <Text style={s.sectionTitle}>Seu perfil</Text>
        </View>
        <Field
          label="Como podemos chamar você?"
          placeholder="Seu primeiro nome"
          value={name}
          onChangeText={setName}
          maxLength={40}
          autoComplete="given-name"
        />
        <Field
          label="Salário mensal (R$)"
          placeholder="Ex.: 3500,00"
          value={salary}
          onChangeText={setSalary}
          maxLength={18}
          keyboardType="decimal-pad"
          hint="Cria uma receita automática por mês a partir deste mês. Deixe em branco ou use zero para desativar."
        />
        <Field
          label="Dia do recebimento"
          placeholder="De 1 a 31"
          value={salaryDay}
          onChangeText={setSalaryDay}
          maxLength={2}
          keyboardType="number-pad"
          hint="O salário fica previsto até esse dia e depois entra como recebido. Se o mês tiver menos dias, usamos o último dia."
        />
        <View style={{ gap: 10 }}>
          <Text style={s.fieldLabel}>Conta para receber o salário</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[{ id: null, name: "Sem conta" }, ...data.accounts].map((account) => (
              <Pressable key={account.id ?? "none"} accessibilityRole="button" accessibilityState={{ selected: salaryAccountId === account.id }}
                onPress={() => setDraft({ ...activeDraft, salaryAccountId: account.id })} style={[s.pill, salaryAccountId === account.id && s.pillActive]}>
                <Text style={[s.body, { color: salaryAccountId === account.id ? colors.onPrimary : colors.muted }]}>{account.name}</Text>
              </Pressable>
            ))}
          </View>
          {!data.accounts.length && <Button title="Cadastrar conta bancária" secondary onPress={() => router.push("/account")} />}
        </View>
        <Text style={s.label}>
          Alterações de valor e dia ajustam o salário deste mês e dos próximos.
          Os meses anteriores são mantidos. Se já registrou o salário
          deste mês manualmente, ajuste esse registro para evitar somar duas vezes.
        </Text>
        <Field
          label="Limite mensal de gastos (R$)"
          placeholder="Ex.: 2500,00"
          value={budget}
          onChangeText={setBudget}
          maxLength={18}
          keyboardType="decimal-pad"
          hint="Considera despesas pagas e pendentes. No cartão, vale o mês da fatura. Deixe em branco para desativar."
        />
        <View style={s.between}>
          <View style={s.grow}>
            <Text style={s.fieldLabel}>Ocultar valores</Text>
            <Text style={s.label}>Mais privacidade ao abrir o app.</Text>
          </View>
          <Switch
            accessibilityLabel="Ocultar valores"
            value={hidden}
            onValueChange={setHidden}
            trackColor={{ false: colors.inputLine, true: colors.primary }}
            thumbColor={colors.onPrimary}
          />
        </View>
        <Button
          title="Salvar perfil"
          busy={busy}
          onPress={() => void saveSettings()}
        />
      </View>
      <ErrorMessage text={error} />
      {message ? (
        <View
          accessibilityRole="alert"
          style={{ padding: 14, borderRadius: 12, backgroundColor: colors.softGreen }}
        >
          <Text style={[s.body, { color: colors.green }]}>{message}</Text>
        </View>
      ) : null}
    </Screen>
  );
}
