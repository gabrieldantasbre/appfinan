import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import {
  Button,
  confirmAction,
  EmptyState,
  ErrorMessage,
  Field,
  FormScreen,
} from "../components/ui";
import { moneyInput, newId, parseMoney } from "../lib/finance";
import { goalProgress } from "../lib/investments";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";

export default function GoalForm() {
  const { colors, styles: s } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveGoal, deleteGoal, money, portfolio } = useFinance();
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
    setBusy(true);
    setError("");
    try {
      await saveGoal({
        id: existing?.id ?? newId(),
        name: name.trim(),
        targetCents,
        savedCents,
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
