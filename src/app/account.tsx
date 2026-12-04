import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { BankBadge, LedgerButton, LedgerError, LedgerField, LedgerScreen, LedgerSelect, useLedgerTheme } from "../components/ledger-ui";
import { confirmAction } from "../components/ui";
import { accountIcons, banks, getBank } from "../lib/accounts";
import { moneyInput, newId, parseBalance } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import type { BankAccount } from "../types";

export default function AccountForm() {
  const { c, d } = useLedgerTheme();
  const { id, bank } = useLocalSearchParams<{ id?: string; bank?: string }>();
  const { data, saveAccount, deleteAccount } = useFinance();
  const existing = data.accounts.find((account) => account.id === id);
  const [bankId, setBankId] = useState(existing?.bankId ?? (banks.some((item) => item.id === bank) ? bank! : "inter"));
  const [name, setName] = useState(existing?.name ?? (bank ? getBank(bank).name : ""));
  const [balance, setBalance] = useState(existing ? moneyInput(existing.openingBalanceCents) : "0,00");
  const [icon, setIcon] = useState<BankAccount["icon"]>(existing?.icon ?? "bank");
  const [chooseIcon, setChooseIcon] = useState(false);
  const [excluded, setExcluded] = useState(existing ? !existing.includeInTotal : false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (busy) return;
    const openingBalanceCents = parseBalance(balance);
    if (!name.trim()) return setError("Informe um nome para identificar esta conta.");
    if (openingBalanceCents === null) return setError("Informe um saldo válido, como 1500,00 ou -100,00.");
    setError(""); setBusy(true);
    try {
      await saveAccount({ id: existing?.id ?? newId(), name: name.trim(), bankId, icon, openingBalanceCents, includeInTotal: !excluded });
      router.back();
    } catch {
      setError("Não foi possível salvar a conta. Tente novamente.");
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!existing || busy) return;
    setBusy(true); setError("");
    try { await deleteAccount(existing.id); router.back(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível excluir a conta."); }
    finally { setBusy(false); }
  }

  return (
    <LedgerScreen form title={existing ? "Editar conta manual" : "Nova conta manual"} subtitle="Preencha os dados da conta que você deseja criar.">
      {id && !existing ? <LedgerError text="Conta não encontrada. Volte e escolha outra conta." /> : <>
        <View style={{ alignItems: "center", gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Selecionar ícone da conta" onPress={() => setChooseIcon(!chooseIcon)}
            style={{ borderWidth: 1, borderColor: c.line, padding: 8, borderRadius: 48 }}>
            <BankBadge bankId={bankId} icon={icon} size={58} />
          </Pressable>
          <Text style={d.muted}>Selecione um ícone</Text>
          {chooseIcon && <View style={[d.row, { flexWrap: "wrap", justifyContent: "center" }]}>
            {accountIcons.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityLabel={`Ícone ${option}`}
              accessibilityState={{ selected: icon === option }} onPress={() => { setIcon(option); setChooseIcon(false); }}
              style={{ padding: 5, borderWidth: 1, borderColor: icon === option ? c.green : c.line, borderRadius: 30 }}>
              <BankBadge bankId={bankId} icon={option} />
            </Pressable>)}
          </View>}
        </View>
        <LedgerSelect label="Banco / instituição" value={bankId} onChange={(next) => {
          if (!name.trim() || name === getBank(bankId).name) setName(getBank(next).name);
          setBankId(next);
        }} options={banks.map((bank) => ({ value: bank.id, label: bank.name, leading: <BankBadge bankId={bank.id} /> }))} />
        <LedgerField label="Nome da conta *" value={name} onChangeText={setName} placeholder="Insira um nome para identificar esta conta" maxLength={60} style={{ borderColor: c.green }} />
        <LedgerField label="Saldo inicial da conta (R$)" value={balance} onChangeText={setBalance} placeholder="0,00" keyboardType="numbers-and-punctuation" maxLength={20}
          hint={existing ? "Saldo de partida, antes dos lançamentos vinculados." : "Informe o saldo de partida. Os lançamentos desta conta serão somados a ele."} />
        <View style={d.row}>
          <Switch accessibilityLabel="Não somar no Saldo Geral" value={excluded} onValueChange={setExcluded} trackColor={{ false: c.inputLine, true: c.green }} thumbColor="#FFFFFF" />
          <Text style={[d.body, d.grow]}>Não somar no Saldo Geral</Text>
        </View>
        <Text style={d.muted}>Cadastro manual. Você registra os saldos e lançamentos da conta.</Text>
        <LedgerError text={error} />
        <View style={d.row}>
          <View style={d.grow}><LedgerButton title="Cancelar" outline disabled={busy} onPress={() => router.back()} /></View>
          <View style={[d.grow, { flex: 1.5 }]}><LedgerButton title={existing ? "Salvar conta" : "Criar nova conta"} disabled={!name.trim()} busy={busy} onPress={() => void save()} /></View>
        </View>
        {existing && <Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmAction("Excluir conta?", "Apenas contas sem lançamentos e sem vínculo com o salário podem ser excluídas.", "Excluir", () => void remove())}
          style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}><Text style={[d.body, { color: c.red }]}>Excluir conta</Text></Pressable>}
      </>}
    </LedgerScreen>
  );
}
