import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { LedgerButton, LedgerError, LedgerField, LedgerScreen } from "../components/ledger-ui";
import { displayDate, maskDate, moneyInput, parseDate, parseMoney, todayISO } from "../lib/finance";
import { isStockTicker } from "../lib/investments";
import { useFinance } from "../state/FinanceProvider";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/investments");
}

export default function StockQuoteForm() {
  const { ticker } = useLocalSearchParams<{ ticker?: string }>();
  const { data, saveStockQuote } = useFinance();
  const existing = data.investments.quotes.find((item) => item.ticker === ticker);
  const [price, setPrice] = useState(existing ? moneyInput(existing.priceCents) : "");
  const [date, setDate] = useState(displayDate(todayISO()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function save() {
    if (saving.current || !isStockTicker(ticker)) return;
    const priceCents = parseMoney(price);
    const iso = parseDate(date);
    if (!priceCents) return setError("Informe uma cotação maior que zero.");
    if (!iso || iso > todayISO()) return setError("Informe uma data válida até hoje.");
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await saveStockQuote({ ticker, priceCents, date: iso });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a cotação.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <LedgerScreen form title="Atualizar cotação" subtitle={ticker} onClose={close}>
      {!isStockTicker(ticker) ? <LedgerError text="Escolha uma ação na carteira." /> : (
        <>
          <LedgerField label="Cotação por ação (R$)" value={price} onChangeText={setPrice} placeholder="0,00" keyboardType="decimal-pad" maxLength={18} />
          <LedgerField label="Data da cotação" value={date} onChangeText={(text) => setDate(maskDate(text))} maxLength={10} keyboardType="number-pad" />
          <LedgerError text={error} />
          <LedgerButton title="Salvar cotação" icon="checkmark" busy={busy} onPress={() => void save()} />
        </>
      )}
    </LedgerScreen>
  );
}
