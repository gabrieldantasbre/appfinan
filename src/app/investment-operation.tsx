import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { BankBadge, LedgerButton, LedgerError, LedgerField, LedgerScreen, LedgerSelect, useLedgerTheme } from "../components/ledger-ui";
import { displayDate, maskDate, MAX_CENTS, moneyInput, newId, parseDate, parseMoney, todayISO } from "../lib/finance";
import { isStockOperation, isStockTicker } from "../lib/investments";
import { useFinance } from "../state/FinanceProvider";
import type { InvestmentOperation } from "../types";

const operationTitles = { buy: "Registrar compra", sell: "Registrar venda", deposit: "Guardar dinheiro", withdraw: "Retirar do cofre" };

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/investments");
}

export default function InvestmentOperationForm() {
  const { d } = useLedgerTheme();
  const { id, mode, ticker: requestedTicker, vaultId: requestedVault } = useLocalSearchParams<{
    id?: string; mode?: string; ticker?: string; vaultId?: string;
  }>();
  const { data, money, saveInvestmentOperation } = useFinance();
  const { vaults, operations } = data.investments;
  const existing = operations.find((item) => item.id === id);
  const stock = existing && isStockOperation(existing) ? existing : undefined;
  const vaultOperation = existing && !isStockOperation(existing) ? existing : undefined;
  const type = existing?.type ?? (mode === "sell" || mode === "deposit" || mode === "withdraw" ? mode : "buy");
  const isStock = type === "buy" || type === "sell";
  const isInflow = type === "sell" || type === "withdraw";
  const [ticker, setTicker] = useState(stock?.ticker ?? requestedTicker ?? "");
  const [quantity, setQuantity] = useState(stock ? String(stock.quantity) : "");
  const [value, setValue] = useState(stock ? moneyInput(stock.priceCents) : vaultOperation ? moneyInput(vaultOperation.amountCents) : "");
  const [date, setDate] = useState(displayDate(existing?.date ?? todayISO()));
  const [vaultId, setVaultId] = useState(vaultOperation?.vaultId ?? requestedVault ?? vaults[0]?.id ?? "");
  const [accountId, setAccountId] = useState(existing?.accountId ?? data.accounts[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const activeAccountId = data.accounts.some((item) => item.id === accountId) ? accountId : data.accounts[0]?.id ?? "";
  const activeVaultId = vaults.some((item) => item.id === vaultId) ? vaultId : vaults[0]?.id ?? "";
  const cents = parseMoney(value);
  const shares = Number(quantity);
  const validShares = /^\d+$/.test(quantity) && Number.isSafeInteger(shares) && shares > 0;
  const total = cents !== null && validShares ? cents * shares : 0;

  async function save() {
    if (saving.current) return;
    const iso = parseDate(date);
    if (!iso || iso > todayISO()) return setError("Informe uma data válida até hoje.");
    if (!cents || !activeAccountId) return setError("Informe um valor maior que zero e escolha a conta.");
    const base = { id: existing?.id ?? newId(), date: iso, accountId: activeAccountId };
    let operation: InvestmentOperation;
    if (type === "buy" || type === "sell") {
      const symbol = ticker.trim().toUpperCase();
      if (!isStockTicker(symbol)) return setError("Informe um código de ação válido, como ABCD3.");
      if (!validShares) return setError("Informe a quantidade inteira de ações.");
      if (!Number.isSafeInteger(total) || total > MAX_CENTS) return setError("O valor total da operação é muito alto.");
      operation = { ...base, type, ticker: symbol, quantity: shares, priceCents: cents };
    } else {
      if (!activeVaultId) return setError("Escolha o cofre desta movimentação.");
      operation = { ...base, type, vaultId: activeVaultId, amountCents: cents };
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await saveInvestmentOperation(operation);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a movimentação.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <LedgerScreen form title={existing ? "Editar movimentação" : operationTitles[type]} onClose={close}>
      {id && !existing ? <LedgerError text="Movimentação não encontrada." /> : !data.accounts.length ? (
        <>
          <Text style={d.body}>Cadastre uma conta para registrar a origem ou o destino do dinheiro.</Text>
          <LedgerButton title="Adicionar conta" icon="add" onPress={() => router.push("/account")} />
        </>
      ) : !isStock && !vaults.length ? (
        <LedgerButton title="Criar um cofre" icon="add" onPress={() => router.push("/vault")} />
      ) : (
        <>
          {isStock ? (
            <>
              <LedgerField label="Código da ação" value={ticker} onChangeText={setTicker} autoCapitalize="characters"
                autoCorrect={false} placeholder="Ex. ABCD3" maxLength={15} />
              <View style={[d.row, { alignItems: "flex-start" }]}>
                <View style={d.grow}><LedgerField label="Quantidade" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" maxLength={12} /></View>
                <View style={d.grow}><LedgerField label="Preço por ação (R$)" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="0,00" maxLength={18} /></View>
              </View>
              {total > 0 && total <= MAX_CENTS && <Text style={d.body}>Total da operação · {money(total)}</Text>}
            </>
          ) : (
            <>
              <LedgerSelect label="Cofre" value={activeVaultId} onChange={setVaultId} options={vaults.map((item) => ({ value: item.id, label: item.name }))} />
              <LedgerField label="Valor (R$)" value={value} onChangeText={setValue} placeholder="0,00" keyboardType="decimal-pad" maxLength={18} />
            </>
          )}
          <LedgerSelect label={isInflow ? "Conta de destino" : "Conta de origem"} value={activeAccountId} onChange={setAccountId}
            options={data.accounts.map((item) => ({ value: item.id, label: item.name, leading: <BankBadge bankId={item.bankId} icon={item.icon} size={26} /> }))} />
          <LedgerField label="Data" value={date} onChangeText={(text) => setDate(maskDate(text))} maxLength={10} keyboardType="number-pad" placeholder="DD/MM/AAAA" />
          <LedgerError text={error} />
          <LedgerButton title="Salvar movimentação" icon="checkmark" busy={busy} onPress={() => void save()} />
        </>
      )}
    </LedgerScreen>
  );
}
