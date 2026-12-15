import { router } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { LedgerSelect } from "../components/ledger-ui";
import { InstallmentInvoices } from "../components/InstallmentInvoices";
import type { FirstInvoice } from "../types";
import { AmountLine } from "../components/PlanningCards";
import { Button, ErrorMessage, Field, FormScreen } from "../components/ui";
import { categoryLabel, isCategoryArchived } from "../lib/categories";
import { displayDate, maskDate, newId, parseDate, parseMoney } from "../lib/finance";
import { simulate } from "../lib/purchase";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";

export default function PurchaseForm() {
  const { data, today, money, saveTransaction } = useFinance();
  const { styles: s } = useTheme();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(displayDate(today));
  const [interest, setInterest] = useState("");
  const [count, setCount] = useState("1");
  const [accountId, setAccount] = useState(data.accounts[0]?.id ?? "");
  const [cardId, setCard] = useState("");
  const [firstInvoice, setFirstInvoice] = useState<FirstInvoice>("next");
  const card = data.cards.find(c => c.id === cardId);
  const purchaseDate = parseDate(date);
  const categories = data.categories.filter(c => c.type === "expense" && !isCategoryArchived(c,data.categories));
  const [category, setCategory] = useState(categories.find(c => c.id === "shopping")?.id ?? categories[0]?.id ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  type Result = ReturnType<typeof simulate>;
  const [preview, setPreview] = useState<{ source: typeof data; result: Result; cash: Result }>();
  function calculate() {
    try {
      const p = { name, amount:parseMoney(price) ?? 0, date:parseDate(date) ?? "", accountId, category };
      const cash = simulate(data,{ ...p, interest:0,count:1 },today);
      const result = cardId ? simulate(data,{ ...p, cardId, firstInvoice, interest:parseMoney(interest || "0") ?? -1,count:Number(count) },today) : cash;
      setPreview({ source:data, result, cash });
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Revise os valores."); }
  }
  async function confirm(result: Result) {
    if (lock.current || preview?.source !== data) return;
    lock.current = true;
    setBusy(true);
    try {
      await saveTransaction({ ...result.transaction, id:newId() },result.plan);
      router.back();
    } catch { setError("Não foi possível registrar. Revise os dados."); lock.current = false; setBusy(false); }
  }
  const result = preview?.source === data ? preview.result : null;
  return <FormScreen title="Posso comprar?" subtitle="Simule sem alterar seus lançamentos.">
    {result && preview ? <>
      <View style={s.card}>
        <Text style={s.sectionTitle}>{result.rating}</Text>
        <Text style={s.body}>{name} · {displayDate(result.transaction.date)} · {data.accounts.find(a => a.id === accountId)?.name}</Text>
        <Text style={s.label}>{result.reasons}</Text>
        <AmountLine label="Custo total" cents={result.total} />
        <AmountLine label="Saldo atual após a compra" cents={result.balance} />
        <AmountLine label="Livre após a compra" cents={result.free} />
        <AmountLine label="Redução do livre" cents={result.impact} />
        <AmountLine label="Reservas protegidas no cálculo" cents={result.protectedCents} />
        <Text style={s.label}>O teste de metas compara o saldo previsto com a margem, as reservas protegidas e os aportes planejados a partir do próximo mês. Os aportes não geram débitos.</Text>
        {cardId && <>
          <Text style={s.body}>{data.cards.find(c => c.id === cardId)?.name} · {count} parcela(s)</Text>
          <AmountLine label="À vista" cents={preview.cash.total} />
          <AmountLine label="Livre se pagar à vista" cents={preview.cash.free} />
          <Text style={s.label}>Comparação na mesma conta · {preview.cash.rating}</Text>
        </>}
        <Text style={s.body}>Meses com déficit · {result.deficits.join(", ") || "nenhum no período"}</Text>
        <AmountLine label={"Saldo ao fim de " + result.projected.at(-1)!.month} cents={result.projected.at(-1)!.balance} />
      </View>
      <Button title="Revisar simulação" secondary disabled={busy} onPress={() => setPreview(undefined)} />
      <Button title="Confirmar lançamento" busy={busy} onPress={() => void confirm(result)} />
      {result.installments.map(i => <View key={i.date} style={s.card}>
        <AmountLine label={displayDate(i.date)} cents={i.amount} />
        {i.invoice !== null && <AmountLine label="Fatura em aberto após compra" cents={i.invoice} />}
        <Text style={s.body}>Categoria · {money(i.category)} {i.limit && "de " + money(i.limit)}</Text>
        <Text style={s.label}>Despesas no mês · {money(i.expenses)} {i.share !== null && " · " + Math.round(i.share * 100) + "% do salário"}</Text>
      </View>)}
    </> : <>
      <Field label="Produto" maxLength={100} value={name} onChangeText={setName} />
      <Field label="Preço à vista (R$)" value={price} keyboardType="decimal-pad" onChangeText={setPrice} />
      <LedgerSelect label="Forma de pagamento" value={cardId} options={[{ value:"",label:"À vista" },
        ...data.cards.map(c => ({ value:c.id,label:"Crédito · " + c.name }))]} onChange={v => {
          setCard(v);
          setFirstInvoice("next");
          const account = data.cards.find(c => c.id === v)?.paymentAccountId;
          if (account) setAccount(account);
        }} />
      {cardId ? <>
        <Field label="Parcelas mensais" keyboardType="number-pad" maxLength={3} value={count} onChangeText={setCount} />
        <Field label="Juros totais (R$)" keyboardType="decimal-pad" value={interest} onChangeText={setInterest} />
      </> : null}
      <LedgerSelect label="Conta de pagamento" value={accountId} onChange={setAccount} options={data.accounts.map(a => ({value:a.id,label:a.name}))} />
      <LedgerSelect label="Categoria" value={category} onChange={setCategory} options={categories.map(c => ({value:c.id,label:categoryLabel(c,data.categories)}))} />
      <Field label="Data da compra" keyboardType="number-pad" value={date} onChangeText={v => setDate(maskDate(v))} />
      {card && purchaseDate && Number(count) > 1 && <InstallmentInvoices date={purchaseDate} card={card}
        count={Number(count)} value={firstInvoice} onChange={setFirstInvoice} />}
      <Button title="Simular compra" onPress={calculate} />
    </>}
    <ErrorMessage text={error} />
  </FormScreen>;
}
