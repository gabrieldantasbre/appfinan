import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { LedgerButton, LedgerError, LedgerField, LedgerScreen, LedgerSelect } from "../components/ledger-ui";
import { newId } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: "/investments", params: { section: "vaults" } });
}

export default function VaultForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveVault } = useFinance();
  const existing = data.investments.vaults.find((item) => item.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [goalId, setGoalId] = useState(existing?.goalId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const usedGoals = new Set(data.investments.vaults.filter((item) => item.id !== id).map((item) => item.goalId));
  const availableGoals = data.goals.filter((item) => !usedGoals.has(item.id));

  async function save() {
    if (saving.current) return;
    if (!name.trim()) return setError("Informe o nome do cofre.");
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await saveVault({ id: existing?.id ?? newId(), name: name.trim(), ...(goalId ? { goalId } : {}) });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o cofre.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <LedgerScreen form title={existing ? "Editar cofre" : "Novo cofre"} onClose={close}>
      {id && !existing ? <LedgerError text="Cofre não encontrado." /> : (
        <>
          <LedgerField label="Nome do cofre" value={name} onChangeText={setName} maxLength={60} placeholder="Ex. Reserva de emergência" />
          <LedgerSelect label="Vincular a uma meta" value={goalId} onChange={setGoalId} options={[
            { value: "", label: "Sem meta vinculada" }, ...availableGoals.map((item) => ({ value: item.id, label: item.name })),
          ]} />
          <LedgerError text={error} />
          <LedgerButton title={existing ? "Salvar cofre" : "Criar cofre"} icon="checkmark" busy={busy} onPress={() => void save()} />
        </>
      )}
    </LedgerScreen>
  );
}
