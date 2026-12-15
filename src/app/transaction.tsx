import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  BankBadge, LedgerButton, LedgerError, LedgerField, LedgerIconButton, LedgerScreen,
  LedgerSelect, useLedgerTheme,
} from "../components/ledger-ui";
import { CategoryBadge, confirmAction, Icon } from "../components/ui";
import { initialSchedule, LaunchSchedule, parseSchedule, type ScheduleDraft } from "../components/LaunchSchedule";
import { InstallmentInvoices } from "../components/InstallmentInvoices";
import { invoiceAdjustment } from "../lib/transactions";
import { categoryIcons, categoryLabel, isCategoryArchived } from "../lib/categories";
import {
  displayDate, invoiceDueDate, isFuturePendingOccurrence, isISODate, maskDate, moneyInput, monthLabel, newId,
  occurrenceLabel, parseDate, parseMoney, shiftMonth, transactionMonth,
} from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import type { ExpenseKind, FirstInvoice, TransactionType } from "../types";

const paymentOptions = {
  other: "À vista / outros",
  credit: "Cartão de crédito",
  bill: "Boleto",
  "personal-debt": "Dívida com pessoa",
} satisfies Record<"other" | "credit" | ExpenseKind, string>;
type PaymentOption = keyof typeof paymentOptions;

export default function TransactionForm() {
  const { c, d } = useLedgerTheme();
  const { id, fixed, type: requestedType, accountId: requestedAccount, date: requestedDate, pending, payment, cardId: requestedCard } =
    useLocalSearchParams<{ id?: string; fixed?: string; type?: string; accountId?: string; date?: string; pending?: string; payment?: PaymentOption; cardId?: string }>();
  const { data, today, saveTransaction, deleteTransaction, setMonth, setAgendaPeriod } = useFinance();
  const existing = data.transactions.find((item) => item.id === id);
  const fromAgenda = !existing && pending === "1";
  const defaultPayment = payment && Object.hasOwn(paymentOptions, payment) ? payment : "other";
  const initialCard = existing
    ? data.cards.find((card) => card.id === existing.cardId)
    : defaultPayment === "credit" ? data.cards.find((card) => card.id === requestedCard) ?? data.cards[0] : undefined;
  const [type, setType] = useState<TransactionType>(existing?.type ?? (requestedType === "income" ? "income" : requestedType === "transfer" ? "transfer" : "expense"));
  const [description, setDescription] = useState(existing?.description ?? "");
  const [amount, setAmount] = useState(existing ? moneyInput(existing.amountCents) : "");
  const [date, setDate] = useState(displayDate(existing?.date ?? (requestedDate && isISODate(requestedDate) ? requestedDate : today)));
  const [paid, setPaid] = useState(existing ? existing.status === "paid" : !fixed && !fromAgenda && defaultPayment === "other");
  const [paymentOption, setPaymentOption] = useState<PaymentOption>(existing
    ? existing.paymentMethod ?? existing.expenseKind ?? "other" : defaultPayment);
  const [cardId, setCardId] = useState(initialCard?.id ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [accountId, setAccountId] = useState(existing?.accountId ?? (data.accounts.some((account) => account.id === requestedAccount)
    ? requestedAccount! : initialCard?.paymentAccountId ?? data.accounts[0]?.id ?? ""));
  const [destinationId, setDestinationId] = useState(existing?.destinationAccountId ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [tags, setTags] = useState(existing?.tags?.join(", ") ?? "");
  const [showNote, setShowNote] = useState(Boolean(existing?.note));
  const [showTags, setShowTags] = useState(Boolean(existing?.tags?.length));
  const [pendingAction, setPendingAction] = useState<"save" | "another" | "delete" | "series" | null>(null);
  const busy = pendingAction !== null;
  const saving = useRef(false);
  const [error, setError] = useState("");
  const [schedule, setSchedule] = useState<ScheduleDraft>(fixed ? { ...initialSchedule, mode: "fixed" } : initialSchedule);
  const [following, setFollowing] = useState(false);
  const [firstInvoice, setFirstInvoice] = useState<FirstInvoice>("next");
  const [adjustSeries, setAdjustSeries] = useState(false);
  const canSchedule = type !== "transfer" && !existing?.occurrence;
  const mode = canSchedule ? schedule.mode : "single";
  const isCredit = type === "expense" && paymentOption === "credit";
  const expenseKind = type === "expense" && (paymentOption === "bill" || paymentOption === "personal-debt") ? paymentOption : undefined;
  const card = data.cards.find((item) => item.id === cardId);
  const paymentLabel = isCredit && mode === "installment" ? "Primeira parcela já paga" : mode !== "single"
    ? type === "income" ? "Primeiro lançamento recebido" : "Primeiro lançamento pago"
    : isCredit ? "Fatura já foi paga" : type === "income" ? "Lançamento recebido" : type === "transfer" ? "Transferência realizada" : "Lançamento pago";
  const activeAccountId = data.accounts.some((account) => account.id === accountId) ? accountId : data.accounts[0]?.id ?? "";
  const parsedDate = parseDate(date);
  const monthlyCredit = isCredit && mode === "installment" && schedule.interval === "monthly";
  const adjustment = useMemo(() => existing && isCredit && existing.cardId === card?.id && existing.date === parsedDate
    ? invoiceAdjustment(data, existing) : null, [data, existing, isCredit, card, parsedDate]);
  const adjustInvoices = adjustSeries && !!adjustment;
  const previewInvoice = adjustInvoices && existing ? adjustment.dates.get(existing.id)
    : card && parsedDate && (existing?.cardId === card.id && existing.date === parsedDate
    ? existing.invoiceDate : invoiceDueDate(parsedDate, card));
  const accountOptions = data.accounts.map((account) => ({
    value: account.id, label: account.name, leading: <BankBadge bankId={account.bankId} icon={account.icon} size={26} />,
  }));
  const availableCategories = data.categories.filter((item) => item.type === type &&
    (item.id === existing?.category || !isCategoryArchived(item, data.categories)));
  const defaultCategoryId = type === "income" ? "salary" : expenseKind === "personal-debt" ? "debts" : expenseKind === "bill" ? "home" : "food";
  const selectedCategory = availableCategories.find((item) => item.id === category) ??
    availableCategories.find((item) => item.id === defaultCategoryId && !isCategoryArchived(item, data.categories)) ??
    availableCategories.find((item) => !isCategoryArchived(item, data.categories));

  function changeSchedule(next: ScheduleDraft) {
    if (schedule.mode !== next.mode) setPaid(next.mode === "single" && !isCredit && !expenseKind && !fromAgenda);
    setSchedule(next);
    setError("");
  }

  function selectCard(nextId: string) {
    setCardId(nextId);
    setFirstInvoice("next");
    setAdjustSeries(false);
    const paymentAccount = data.cards.find((item) => item.id === nextId)?.paymentAccountId;
    if (paymentAccount) setAccountId(paymentAccount);
  }

  async function save(another = false) {
    if (saving.current) return;
    const amountCents = parseMoney(amount);
    const iso = parseDate(date);
    const categoryId = type === "transfer" ? "transfer" : selectedCategory?.id;
    const tagList = [...new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean))];
    if (!description.trim()) return setError("Adicione uma descrição para o lançamento.");
    if (amountCents === null || amountCents <= 0) return setError("Informe um valor maior que zero, como 49,90.");
    if (!iso) return setError("Informe uma data válida no formato DD/MM/AAAA.");
    if (!data.accounts.some((account) => account.id === activeAccountId)) return setError("Selecione a conta do lançamento.");
    if (type === "transfer" && (!destinationId || destinationId === activeAccountId)) return setError("Escolha uma conta de destino diferente da conta de origem.");
    if (!categoryId) return setError("Crie ou restaure uma categoria na aba Categorias para salvar o lançamento.");
    if (tagList.length > 10 || tagList.some((tag) => tag.length > 24)) return setError("Use até 10 tags, com no máximo 24 caracteres cada.");
    saving.current = true;
    setPendingAction(another ? "another" : "save"); setError("");
    try {
      const plan = canSchedule ? parseSchedule(schedule) : undefined;
      if (plan?.kind === "installment" && monthlyCredit) plan.firstInvoice = firstInvoice;
      const saved = await saveTransaction({
        id: existing?.id ?? newId(), type, description: description.trim(), amountCents,
        category: categoryId, date: iso,
        status: paid ? "paid" : "pending", accountId: activeAccountId,
        ...(type === "transfer" ? { destinationAccountId: destinationId } : {}),
        ...(isCredit ? { paymentMethod: "credit" as const } : {}),
        ...(isCredit && card ? { cardId: card.id } : {}),
        ...(expenseKind ? { expenseKind } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(tagList.length ? { tags: tagList } : {}),
        ...(existing?.occurrence ? { occurrence: existing.occurrence } : {}),
      }, plan, adjustInvoices ? "nextInvoice" : following ? "following" : undefined);
      const savedMonth = transactionMonth(saved);
      setMonth(savedMonth);
      if (fromAgenda) setAgendaPeriod(saved.invoiceDate ?? (isCredit ? savedMonth : saved.date));
      if (another) { setDescription(""); setAmount(""); setNote(""); setTags(""); }
      else router.back();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar. Tente novamente."); }
    finally { saving.current = false; setPendingAction(null); }
  }

  async function remove(cancelFollowing = false) {
    if (!existing || saving.current) return;
    saving.current = true;
    setPendingAction(cancelFollowing ? "series" : "delete"); setError("");
    try { await deleteTransaction(existing.id, cancelFollowing); router.back(); }
    catch { setError("Não foi possível excluir o lançamento."); }
    finally { saving.current = false; setPendingAction(null); }
  }

  if (!data.accounts.length) return (
    <LedgerScreen form title="Antes de lançar, crie sua conta" subtitle="Cadastre uma conta para organizar suas receitas, despesas e transferências.">
      <View style={{ alignItems: "center", paddingVertical: 24 }}><Icon name="wallet-outline" color={c.green} size={54} /></View>
      <LedgerButton title="Cadastrar primeira conta" icon="add" onPress={() => router.push("/account")} />
    </LedgerScreen>
  );
  return (
    <LedgerScreen form title={existing ? "Editar lançamento" : "Novo lançamento"}>
      {existing?.source === "salary" ? <>
        <Text style={d.body}>O salário automático é configurado no perfil. Escolha também a conta que recebe o salário.</Text>
        <LedgerButton title="Ajustar salário no perfil" onPress={() => router.replace("/profile")} />
      </> : id && !existing ? <LedgerError text="Lançamento não encontrado. Volte à lista e escolha outro registro." /> : <>
        <View style={[d.row, { backgroundColor: c.inset, borderRadius: 13, padding: 4, gap: 2 }]}>
          {(["expense", "income", "transfer"] as const).filter((option) => !existing?.occurrence || option !== "transfer").map((option) => (
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: type === option }}
              onPress={() => {
                if (type === option) return;
                setType(option);
                setCategory(option === existing?.type ? existing.category : "");
                setPaymentOption("other");
                setPaid(option === "transfer" || (schedule.mode === "single" && !fromAgenda));
              }}
              style={[d.grow, { minHeight: 42, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: type === option ? c.selected : "transparent" }]}>
              <Text style={[d.body, { fontSize: 13, fontWeight: "600", color: type === option ? c.text : c.muted }]}>
                {option === "expense" ? "Despesa" : option === "income" ? "Receita" : "Transferência"}
              </Text>
            </Pressable>
          ))}
        </View>
        {existing?.occurrence && (
          existing.occurrence.kind === "fixed" && existing.status === "pending" ?
            <LedgerSelect label="Aplicar alterações" value={following ? "all" : "one"} onChange={v => setFollowing(v === "all")}
              options={[{ value: "one", label: "Só esta ocorrência" }, { value: "all", label: "Esta e próximas pendências (exceto data e baixa)" }]} />
            : <Text style={d.muted}>{occurrenceLabel(existing)} · {adjustInvoices
              ? "Os vencimentos serão ajustados em toda a compra. Os demais campos valem só para esta parcela."
              : "As alterações valem só para este lançamento."}</Text>
        )}
        <LedgerField label={expenseKind === "personal-debt" ? "Pessoa a pagar" : "Descrição"}
          placeholder={expenseKind === "personal-debt" ? "Ex.: Ana" : expenseKind === "bill" ? "Ex.: Conta de energia" : "Adicione uma descrição para o lançamento"}
          value={description} onChangeText={setDescription} maxLength={100} style={{ borderColor: c.green }} />
        <View style={[d.row, { alignItems: "flex-start" }]}>
          <View style={d.grow}>
            <LedgerField label={mode === "installment" ? "Valor total (R$)" : mode === "fixed" ? "Valor por lançamento (R$)" : "Valor (R$)"} placeholder="0,00" value={amount} onChangeText={(value) => { setAmount(value); setError(""); }} keyboardType="decimal-pad" maxLength={18} />
          </View>
          <View style={d.grow}>
            <LedgerField label={mode === "fixed" ? isCredit ? "Primeira compra" : "1º vencimento" : mode !== "single" ? "Data inicial" : isCredit ? "Data da compra" : expenseKind ? "Vencimento" : fromAgenda && type === "income" ? "Data prevista" : "Data"} placeholder="DD/MM/AAAA" value={date} onChangeText={(value) => { setDate(maskDate(value)); setError(""); }} keyboardType="number-pad" maxLength={10} />
          </View>
        </View>
        {canSchedule && (
          <LaunchSchedule draft={schedule} onChange={changeSchedule} startDate={parsedDate} showDates={!monthlyCredit} />
        )}
        <View style={d.row}>
          <Switch
            accessibilityLabel={paymentLabel}
            value={paid}
            onValueChange={setPaid}
            trackColor={{ false: c.inputLine, true: c.primary }}
            thumbColor={c.onPrimary}
          />
          <Text style={[d.body, d.grow]}>{paymentLabel}</Text>
        </View>
        {mode !== "single" && <Text style={d.muted}>Os lançamentos seguintes são criados como pendentes.</Text>}
        <View style={[d.row, { alignItems: "flex-start", flexWrap: "wrap" }]}>
          <View style={[d.grow, { minWidth: 125 }]}><LedgerSelect label={type === "transfer" ? "Conta de origem" : isCredit ? "Conta de pagamento" : "Conta"} value={activeAccountId} onChange={setAccountId} options={accountOptions} /></View>
          <View style={[d.grow, { minWidth: 125 }]}>
            {type === "transfer"
              ? <LedgerSelect label="Conta de destino" value={destinationId} onChange={setDestinationId} options={accountOptions.filter((option) => option.value !== activeAccountId)} />
              : <LedgerSelect label="Categoria" value={selectedCategory?.id ?? ""} onChange={setCategory} options={availableCategories.map((item) => ({
                value: item.id,
                label: categoryLabel(item, data.categories),
                detail: isCategoryArchived(item, data.categories) ? "Arquivada" : undefined,
                leading: <CategoryBadge icon={item.icon} color={categoryIcons[item.icon].color} size={26} />,
              }))} />}
          </View>
        </View>
        {type === "transfer" && data.accounts.length < 2 && <LedgerButton title="Cadastrar conta de destino" outline icon="add" onPress={() => router.push("/account")} />}
        {type === "expense" && <View style={{ gap: 10 }}>
          <Text style={d.label}>Forma de pagamento</Text>
          <View style={[d.row, { flexWrap: "wrap" }]}>
            {(Object.keys(paymentOptions) as PaymentOption[]).map((option) => (
              <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: paymentOption === option }}
                onPress={() => {
                  if (paymentOption === option) return;
                  setPaymentOption(option);
                  setPaid(option === "other" && mode === "single" && !fromAgenda);
                  if (option === "credit" && !cardId && data.cards[0]) selectCard(data.cards[0].id);
                }} style={[d.chip, paymentOption === option && d.activeChip]}>
                <Text style={d.body}>{paymentOptions[option]}</Text>
              </Pressable>
            ))}
          </View>
          {isCredit && <>
            {data.cards.length > 0 ? <LedgerSelect label="Cartão vinculado" value={cardId} onChange={selectCard} options={[
              { value: "", label: "Sem cartão vinculado" },
              ...data.cards.map((item) => ({ value: item.id, label: item.name })),
            ]} /> : <LedgerButton title="Cadastrar cartão" icon="add" outline onPress={() => router.push("/card")} />}
            {adjustment && <View style={d.row}>
              <Switch accessibilityLabel="Ajustar faturas desta compra" value={adjustInvoices} onValueChange={setAdjustSeries} />
              <Text style={[d.body, d.grow]}>Ajustar faturas desta compra para {displayDate(adjustment.first)} a {displayDate(adjustment.last)}</Text>
            </View>}
            {monthlyCredit && card && parsedDate
              ? <InstallmentInvoices date={parsedDate} card={card} count={Number(schedule.installments)}
                  value={firstInvoice} onChange={setFirstInvoice} />
              : <Text style={d.muted}>{card
              ? previewInvoice ? `${mode === "single" ? "Vencimento da fatura" : "Vencimento da primeira fatura"} · ${displayDate(previewInvoice)}`
                : "O vencimento segue o fechamento e o dia de pagamento do cartão."
              : parsedDate && (mode === "single" || monthlyCredit) ? `Fatura de ${monthLabel(shiftMonth(parsedDate.slice(0, 7), 1))}. Vincule um cartão para definir o vencimento.`
                : "Vincule um cartão para definir o vencimento na Agenda."}</Text>}
          </>}
        </View>}
        <View style={[d.row, { gap: 18 }]}>
          <View style={{ alignItems: "center", gap: 5 }}><LedgerIconButton label="Adicionar observação" icon="chatbubble-ellipses-outline" active={showNote} onPress={() => setShowNote(!showNote)} /><Text style={d.muted}>Observação</Text></View>
          <View style={{ alignItems: "center", gap: 5 }}><LedgerIconButton label="Adicionar tags" icon="pricetag-outline" active={showTags} onPress={() => setShowTags(!showTags)} /><Text style={d.muted}>Tags</Text></View>
        </View>
        {showNote && <LedgerField label="Observação" placeholder="Detalhes deste lançamento" value={note} onChangeText={setNote} multiline maxLength={500} style={{ minHeight: 90, textAlignVertical: "top" }} />}
        {showTags && <>
          <LedgerField label="Tags" placeholder="Ex.: casa, mercado" value={tags} onChangeText={setTags} maxLength={258} hint="Separe por vírgulas. Até 10 tags de 24 caracteres." />
          {data.savedTags.length > 0 && <LedgerSelect label="Reutilizar tag" value="" placeholder="Selecionar tag"
            options={data.savedTags.map((item) => ({ value: item, label: item }))}
            onChange={(value) => {
              const list = [...new Set([...tags.split(",").map((tag) => tag.trim()).filter(Boolean), value])];
              if (list.length <= 10) setTags(list.join(", "));
              else setError("Use até 10 tags por lançamento.");
            }} />}
        </>}
        <LedgerError text={error} />
        <View style={d.divider} />
        <LedgerButton title="Salvar lançamento" icon="checkmark" disabled={busy} busy={pendingAction === "save"} onPress={() => void save()} />
        {!existing && <LedgerButton title="Salvar e criar outro" icon="add-circle-outline" outline
          disabled={busy} busy={pendingAction === "another"} onPress={() => void save(true)} />}
        <LedgerButton title={existing ? "Excluir lançamento" : "Cancelar lançamento"} outline destructive={!!existing}
          icon={existing ? "trash-outline" : "close"} disabled={busy} busy={pendingAction === "delete"}
          onPress={() => existing ? confirmAction("Excluir lançamento?", `O registro “${existing.description}” será removido.`, "Excluir", () => void remove()) : router.back()} />
        {existing?.occurrence && data.transactions.some((item) => isFuturePendingOccurrence(item, existing)) && (
          <LedgerButton
            title="Cancelar próximas pendências da série"
            busy={pendingAction === "series"}
            outline
            disabled={busy}
            onPress={() => confirmAction(
              "Cancelar pendências da série?",
              "Os lançamentos pendentes a partir desta ocorrência serão excluídos. Os pagos ou recebidos serão mantidos.",
              "Cancelar pendências",
              () => void remove(true),
            )}
          />
        )}
      </>}
    </LedgerScreen>
  );
}
