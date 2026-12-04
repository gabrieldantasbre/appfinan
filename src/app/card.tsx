import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CardBadge } from "../components/CardBadge";
import { BankBadge, LedgerButton, LedgerError, LedgerField, LedgerScreen, LedgerSelect, useLedgerTheme } from "../components/ledger-ui";
import { cardIcons, isBillingDay, type CardIcon } from "../lib/cards";
import { moneyInput, parseMoney } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";

function closeCardForm() {
  if (router.canGoBack()) router.back();
  else router.replace("/cards");
}

export default function CardForm() {
  const { c, d } = useLedgerTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveCard } = useFinance();
  const existing = data.cards.find((card) => card.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [icon, setIcon] = useState<CardIcon>(existing?.icon ?? "card-outline");
  const [limit, setLimit] = useState(existing ? moneyInput(existing.limitCents) : "");
  const [closingDay, setClosingDay] = useState(String(existing?.closingDay ?? 1));
  const [dueDay, setDueDay] = useState(String(existing?.dueDay ?? 1));
  const [accountId, setAccountId] = useState((existing ? existing.paymentAccountId : data.accounts[0]?.id) ?? "");
  const [chooseIcon, setChooseIcon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function save() {
    if (saving.current) return;
    const limitCents = limit.trim() ? parseMoney(limit) : 0;
    const close = Number(closingDay);
    const due = Number(dueDay);
    if (!name.trim()) return setError("Informe um nome para identificar o cartão.");
    if (limitCents === null) return setError("Informe um limite válido, como 1500,00.");
    if (!isBillingDay(close) || !isBillingDay(due)) return setError("Informe dias de fechamento e vencimento entre 1 e 31.");
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await saveCard({ name: name.trim(), icon, limitCents, closingDay: close, dueDay: due, paymentAccountId: accountId || null }, id);
      closeCardForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o cartão.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <LedgerScreen form title={existing ? "Editar cartão manual" : "Novo cartão manual"} onClose={closeCardForm}>
      {id && !existing ? <LedgerError text="Cartão não encontrado. Volte e escolha outro cartão." /> : (
        <>
          <View style={styles.iconArea}>
            <Pressable accessibilityRole="button" accessibilityLabel="Selecionar ícone do cartão"
              accessibilityState={{ expanded: chooseIcon }} onPress={() => setChooseIcon(!chooseIcon)}
              style={[styles.iconButton, { borderColor: c.inputLine }]}>
              <CardBadge icon={icon} size={54} />
            </Pressable>
            <Text style={d.muted}>Selecione um ícone</Text>
            {chooseIcon && (
              <View accessibilityRole="radiogroup" style={styles.icons}>
                {cardIcons.map((option) => (
                  <Pressable key={option.name} accessibilityRole="radio" accessibilityLabel={option.label}
                    accessibilityState={{ checked: icon === option.name }} onPress={() => { setIcon(option.name); setChooseIcon(false); }}
                    style={[styles.iconButton, { borderColor: icon === option.name ? c.green : c.line, padding: 5 }]}>
                    <CardBadge icon={option.name} size={34} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          <LedgerField label="Nome do cartão *" value={name} onChangeText={setName} maxLength={60}
            placeholder="Ex. Cartão do dia a dia" autoCapitalize="words" />
          <LedgerField label="Limite (R$)" value={limit} onChangeText={setLimit} placeholder="0,00" maxLength={18} keyboardType="decimal-pad" />
          <View style={[d.row, { alignItems: "flex-start" }]}>
            <View style={d.grow}>
              <LedgerField label="Fecha dia" value={closingDay} onChangeText={setClosingDay} keyboardType="number-pad" maxLength={2} />
            </View>
            <View style={d.grow}>
              <LedgerField label="Vence dia" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" maxLength={2} />
            </View>
          </View>
          <LedgerSelect label="Conta de pagamento padrão" value={accountId} onChange={setAccountId} options={[
            { value: "", label: "Sem conta padrão" },
            ...data.accounts.map((account) => ({
              value: account.id, label: account.name, leading: <BankBadge bankId={account.bankId} icon={account.icon} size={26} />,
            })),
          ]} />
          <LedgerError text={error} />
          <View style={d.between}>
            <LedgerButton title="Cancelar" outline disabled={busy} onPress={closeCardForm} />
            <LedgerButton title={existing ? "Salvar cartão" : "Criar novo cartão"} disabled={!name.trim()} busy={busy} onPress={() => void save()} />
          </View>
        </>
      )}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  iconArea: { alignItems: "center", gap: 8 },
  iconButton: { borderWidth: 1, borderRadius: 40, padding: 8 },
  icons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
});
