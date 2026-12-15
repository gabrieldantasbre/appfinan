import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Fragment, useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  BankBadge, LedgerButton, LedgerError, LedgerField, LedgerIconButton, LedgerMonthPicker,
  LedgerScreen, LedgerSelect, useLedgerTheme,
} from "../../components/ledger-ui";
import { CategoryBadge, confirmAction, Icon, openTransactionRecord } from "../../components/ui";
import { FadeIn, useMotionAllowed } from "../../components/Motion";
import { banks, dailyAccountBalances, filterLaunches } from "../../lib/accounts";
import { categoryIcons, categoryLabel, getCategory, isCategoryArchived } from "../../lib/categories";
import { isISODate } from "../../lib/dates";
import { creditDebt, displayDate, monthLabel, occurrenceLabel, shiftMonth, summarize } from "../../lib/finance";
import { firstLaunchDay, lastLaunchDay, launchDateRange, launchPeriodItems, shiftLaunchPeriod, sortLaunches, type LaunchPeriod } from "../../lib/launch-view";
import { useFinance } from "../../state/FinanceProvider";
import type { TransactionStatus } from "../../types";

const periods = [["day", "Dia"], ["week", "Semana"], ["month", "Mês"]] as const;
export default function LaunchesScreen() {
  const { data: { settings } } = useFinance();
  return <Launches key={`${settings.launchOrder}:${settings.launchPeriod}:${settings.dailyBalance}`} />;
}

function Launches() {
  const { c, d } = useLedgerTheme();
  const { data, today, monthlyItems, month, setMonth, money, balances, totalBalance, setTransactionStatuses, deleteTransactions } = useFinance();
  const motion = useMotionAllowed();
  const { accountId, transactionType, cardId, periodMonth } = useLocalSearchParams<{
    accountId?: string; transactionType?: string; cardId?: string; periodMonth?: string;
  }>();
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [account, setAccount] = useState("all");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("all");
  const [cardFilter, setCardFilter] = useState("");
  const [order, setOrder] = useState(data.settings.launchOrder);
  const [period, setPeriod] = useState(data.settings.launchPeriod);
  const [dateCursor, setDateCursor] = useState<{ month: string; date: string }>();
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [limit, setLimit] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    if (!accountId && !transactionType && !cardId && !periodMonth) return;
    if (periodMonth && isISODate(`${periodMonth}-01`)) {
      setMonth(periodMonth);
      setPeriod("month");
    }
    setAccount(data.accounts.find((item) => item.id === accountId)?.id ?? "all");
    setType(transactionType === "credit" || transactionType === "expense" ? transactionType : "all");
    setCategory("all");
    setTag("all");
    setCardFilter(data.cards.find((item) => item.id === cardId)?.id ?? "");
    setSearch("");
    setLimit(50);
    setSelecting(false);
    setSelection(new Set());
    router.setParams({ accountId: undefined, transactionType: undefined, cardId: undefined, periodMonth: undefined });
  }, [accountId, cardId, data.accounts, data.cards, periodMonth, setMonth, transactionType]));
  const { dailyBalance } = data.settings;
  const cursor = dateCursor?.month === month ? dateCursor.date : today.startsWith(month) ? today : month + "-01";
  const range = period === "month" ? null : launchDateRange(cursor, period);
  const items = useMemo(() => period === "month" ? monthlyItems : launchPeriodItems(data, cursor, period, today),
    [data, today, monthlyItems, cursor, period]);
  const filtered = useMemo(() => sortLaunches(filterLaunches(items, { account, type, category, tag, search, cardId: cardFilter }), order),
    [items, account, type, category, tag, search, cardFilter, order]);
  const visible = filtered.slice(0, limit);
  const endOfDay = useMemo(() => dailyBalance
    ? dailyAccountBalances(data, filtered.slice(0, limit).map((item) => item.invoiceDate ?? item.date), account) : new Map<string, number>(),
  [data, account, dailyBalance, filtered, limit]);
  const totals = summarize(filtered);
  const debtMonth = period === "month" ? month : cursor.slice(0, 7);
  const debt = creditDebt(data.transactions, debtMonth);
  const tags = [...new Set([...data.savedTags, ...items.flatMap((item) => item.tags ?? [])])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const selectable = filtered.filter((item) => !item.source);
  const selected = selectable.filter((item) => selection.has(item.id));
  const filterCount = [account !== "all", type !== "all", category !== "all", tag !== "all", Boolean(cardFilter)].filter(Boolean).length;
  const hasFilters = filterCount > 0 || Boolean(search);
  const cardNames = new Map(data.cards.map((card) => [card.id, card.name]));

  function clearFilters() { setAccount("all"); setType("all"); setCategory("all"); setTag("all"); setSearch(""); setCardFilter(""); setLimit(50); }
  function toggleSelection(id: string) {
    setSelection((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  async function changeSelected(status?: TransactionStatus) {
    if (busy || !selected.length) return;
    setBusy(true); setError("");
    try {
      if (status) await setTransactionStatuses(selected.map((item) => item.id), status);
      else await deleteTransactions(selected.map((item) => item.id));
      setSelection(new Set()); setSelecting(false);
    } catch { setError("Não foi possível atualizar os lançamentos. Tente novamente."); }
    finally { setBusy(false); }
  }

  function changePeriod(value: LaunchPeriod) {
    setPeriod(value);
    setLimit(50);
  }
  function stepPeriod(direction: -1 | 1) {
    if (period === "month") return;
    setDateCursor({ month, date: shiftLaunchPeriod(cursor, period, direction) });
    setLimit(50);
  }

  if (!data.accounts.length && !data.transactions.length) return (
    <LedgerScreen title="Lançamentos" subtitle="Receitas, despesas e transferências.">
      <View style={[d.panel, { paddingVertical: 28, alignItems: "center" }]}>
        <View style={{ padding: 20, backgroundColor: c.softGreen, borderRadius: 26 }}><Icon name="wallet-outline" size={42} color={c.green} /></View>
        <Text style={[d.heading, { textAlign: "center" }]}>Comece pelas suas contas</Text>
        <Text style={[d.muted, { textAlign: "center" }]}>Cadastre sua primeira conta bancária. Depois, registre receitas, despesas e transferências em um só lugar.</Text>
        <View style={{ width: "100%" }}><LedgerButton title="Cadastrar primeira conta" icon="add" onPress={() => router.push("/account")} /></View>
        <Text style={d.label}>Escolha seu banco para começar</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {banks.slice(0, 4).map((bank) => <Pressable key={bank.id} accessibilityRole="button" accessibilityLabel={`Cadastrar conta ${bank.name}`} onPress={() => router.push({ pathname: "/account", params: { bank: bank.id } })}
            style={{ width: 125, minHeight: 87, gap: 8, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: c.inset }}>
            <BankBadge bankId={bank.id} /><Text style={d.body}>{bank.name}</Text>
          </Pressable>)}
        </View>
        <Text style={d.muted}>Inter, PicPay, Mercado Pago, Nubank e outros bancos.</Text>
      </View>
    </LedgerScreen>
  );

  return (
    <LedgerScreen title="Lançamentos">
      <View style={[d.panel, { gap: 10 }]}>
        <View style={d.between}>
          <View style={{ gap: 2 }}>
            <Text style={d.muted}>Saldo geral · hoje</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number]}>{money(totalBalance)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Contas do extrato"
            accessibilityState={{ expanded: accountsOpen }} onPress={() => setAccountsOpen((current) => !current)}
            style={[d.row, d.chip, { gap: 6 }]}>
            <Text style={d.body}>Contas</Text>
            <Icon name={accountsOpen ? "chevron-up" : "chevron-down"} size={15} color={c.muted} />
          </Pressable>
        </View>
        {accountsOpen && <><View style={d.between}>
          <Text style={d.muted}>{data.accounts.length} {data.accounts.length === 1 ? "conta cadastrada" : "contas cadastradas"}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/account")} style={{ minHeight: 44, justifyContent: "center" }}><Text style={[d.body, { color: c.green }]}>+ Nova conta</Text></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {data.accounts.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Editar conta ${item.name}`} onPress={() => router.push({ pathname: "/account", params: { id: item.id } })}
            style={{ padding: 16, backgroundColor: c.inset, borderRadius: 18, width: 215, gap: 10 }}>
            <View style={d.row}><BankBadge bankId={item.bankId} icon={item.icon} /><Text numberOfLines={1} style={[d.body, d.grow]}>{item.name}</Text></View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[d.number, d.heading]}>{money(balances.get(item.id) ?? 0)}</Text>
            <Text style={d.muted}>{item.includeInTotal ? "Incluída no saldo geral" : "Fora do saldo geral"}</Text>
          </Pressable>)}
        </ScrollView></>}
      </View>
      <View style={d.panel}>
        <View style={d.between}>
          <LedgerButton title="Lançamento" icon="add" onPress={() => router.push({ pathname: "/transaction", params: {
            ...(account !== "all" && account !== "unassigned" ? { accountId: account } : {}),
            ...(period !== "month" ? { date: cursor } : {}),
          } })} />
          <View style={[d.row, { gap: 7 }]}>
            <LedgerIconButton label={selecting ? "Cancelar seleção" : "Selecionar lançamentos"}
              icon={selecting ? "close" : "checkmark-circle-outline"} active={selecting}
              onPress={() => { setSelecting((current) => !current); setSelection(new Set()); }} />
            <LedgerIconButton label={order === "asc" ? "Ordenar mais recentes primeiro" : "Ordenar mais antigos primeiro"} icon="swap-vertical-outline"
              onPress={() => { setOrder(order === "asc" ? "desc" : "asc"); setLimit(50); }} />
          </View>
        </View>
        <View style={[d.row, { justifyContent: "center", flexWrap: "wrap" }]}>
          {periods.map(([value, label]) => <Pressable key={value} accessibilityRole="button"
            accessibilityState={{ selected: period === value }} onPress={() => changePeriod(value)}
            style={[d.chip, period === value && d.activeChip]}><Text style={d.body}>{label}</Text></Pressable>)}
        </View>
        {range ? <View style={[d.row, { justifyContent: "center" }]}>
          <LedgerIconButton label={period === "week" ? "Semana anterior" : "Dia anterior"} icon="chevron-back"
            disabled={range.start === firstLaunchDay} onPress={() => stepPeriod(-1)} />
          <Text style={[d.body, d.grow, { textAlign: "center", fontWeight: "600" }]}>
            {displayDate(range.start)}{range.start !== range.end ? ` a ${displayDate(range.end)}` : ""}
          </Text>
          <LedgerIconButton label={period === "week" ? "Próxima semana" : "Próximo dia"} icon="chevron-forward"
            disabled={range.end === lastLaunchDay} onPress={() => stepPeriod(1)} />
        </View> : <LedgerMonthPicker />}
        <View style={d.between}>
          <Pressable accessibilityRole="button" accessibilityLabel={filterCount ? `Filtros, ${filterCount} em uso` : "Filtros"}
            accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen((current) => !current)}
            style={[d.row, d.chip, filterCount > 0 && d.activeChip, { gap: 6 }]}>
            <Icon name="options-outline" size={17} color={c.green} />
            <Text style={d.body}>{filterCount ? `Filtros (${filterCount})` : "Filtros"}</Text>
            <Icon name={filtersOpen ? "chevron-up" : "chevron-down"} size={14} color={c.muted} />
          </Pressable>
          <View style={d.row}>{hasFilters && <Pressable accessibilityRole="button" onPress={clearFilters} style={{ minHeight: 44, justifyContent: "center" }}><Text style={[d.muted, { color: c.green }]}>Limpar filtros</Text></Pressable>}<LedgerIconButton label="Buscar lançamentos" icon="search-outline" active={searchOpen} onPress={() => setSearchOpen(!searchOpen)} /></View>
        </View>
        {filtersOpen && <View style={[d.row, { flexWrap: "wrap", alignItems: "flex-start", gap: 8 }]}>
          <View style={[d.grow, { minWidth: 125 }]}><LedgerSelect compact label="Origem" value={account} onChange={(value) => { setAccount(value); setLimit(50); }} options={[
            { value: "all", label: "Todas as contas" }, ...data.accounts.map((item) => ({ value: item.id, label: item.name, leading: <BankBadge bankId={item.bankId} icon={item.icon} size={25} /> })),
            { value: "unassigned", label: "Sem conta" },
          ]} /></View>
          <View style={[d.grow, { minWidth: 125 }]}><LedgerSelect compact label="Tipo" value={type} onChange={(value) => { setType(value); setLimit(50); }} options={[
            { value: "all", label: "Todos os tipos" }, { value: "expense", label: "Despesas" }, { value: "income", label: "Receitas" },
            { value: "transfer", label: "Transferências" }, { value: "credit", label: "Cartão de crédito" }, { value: "pending", label: "Pendentes" }, { value: "paid", label: "Pagos / recebidos" },
            { value: "fixed", label: "Fixos" }, { value: "installment", label: "Parcelados" },
          ]} /></View>
          <View style={[d.grow, { minWidth: 125 }]}><LedgerSelect compact label="Categorias" value={category} onChange={(value) => { setCategory(value); setLimit(50); }} options={[
            { value: "all", label: "Todas as categorias" }, ...data.categories.map((item) => ({
              value: item.id,
              label: categoryLabel(item, data.categories),
              detail: isCategoryArchived(item, data.categories) ? "Arquivada" : undefined,
              leading: <CategoryBadge icon={item.icon} color={categoryIcons[item.icon].color} size={26} />,
            })), { value: "transfer", label: "Transferência" },
          ]} /></View>
          <View style={[d.grow, { minWidth: 125 }]}><LedgerSelect compact label="Tags" value={tag} onChange={(value) => { setTag(value); setLimit(50); }} options={[{ value: "all", label: "Todas as tags" }, ...tags.map((item) => ({ value: item, label: item }))]} /></View>
          {data.cards.length > 0 && <View style={[d.grow, { minWidth: 125 }]}>
            <LedgerSelect compact label="Cartões" value={cardFilter || "all"}
              onChange={(value) => { setCardFilter(value === "all" ? "" : value); setLimit(50); }}
              options={[{ value: "all", label: "Todos os cartões" }, ...data.cards.map((item) => ({ value: item.id, label: item.name }))]} />
          </View>}
        </View>}
        {searchOpen && <LedgerField label="Buscar lançamento" placeholder="Descrição, observação ou tag" value={search} onChangeText={(value) => { setSearch(value); setLimit(50); }} maxLength={100} returnKeyType="search" />}
        <Text style={d.muted}>{filtered.length} {filtered.length === 1 ? "lançamento" : "lançamentos"} no período</Text>
        {selecting && <View style={{ padding: 14, borderRadius: 14, backgroundColor: c.inset, gap: 12 }}>
          <Text style={d.body}>{selected.length} selecionado(s)</Text>
          <LedgerButton title="Selecionar todos do filtro" outline disabled={busy || !selectable.length} onPress={() => setSelection(new Set(selectable.map((item) => item.id)))} />
          <View style={[d.row, { flexWrap: "wrap" }]}>
            <LedgerIconButton label="Marcar selecionados como pagos" icon="checkmark-done-outline" active disabled={!selected.length || busy} onPress={() => void changeSelected("paid")} />
            <LedgerIconButton label="Marcar selecionados como pendentes" icon="time-outline" disabled={!selected.length || busy} onPress={() => void changeSelected("pending")} />
            <LedgerIconButton label="Excluir selecionados" icon="trash-outline" disabled={!selected.length || busy} onPress={() => confirmAction("Excluir lançamentos?", `${selected.length} registro(s) serão excluídos.`, "Excluir", () => void changeSelected())} />
          </View>
          <Text style={d.muted}>Ajuste salários automáticos no perfil e operações de carteira em Investimentos.</Text>
        </View>}
        <LedgerError text={error} />
        {filtered.length > 0 ? <>
          <View style={[d.row, { gap: 20 }]}>
            <View style={d.grow}><Text style={d.muted}>Recebido</Text><Text adjustsFontSizeToFit numberOfLines={1} style={[d.body, d.number, { color: c.green, fontWeight: "600" }]}>{money(totals.income)}</Text></View>
            <View style={d.grow}><Text style={d.muted}>Pago</Text><Text adjustsFontSizeToFit numberOfLines={1} style={[d.body, d.number, { color: c.red, fontWeight: "600" }]}>{money(totals.expense)}</Text></View>
          </View>
          <FadeIn key={`${period}:${period === "month" ? month : cursor}:${order}`} enabled={motion}>
          {visible.map((item, index) => {
            const origin = data.accounts.find((entry) => entry.id === item.accountId);
            const destination = data.accounts.find((entry) => entry.id === item.destinationAccountId);
            const categoryInfo = getCategory(item.category, data.categories);
            const accountLabel = item.source === "investment" ? (origin?.name ?? destination?.name) :
              `${origin?.name ?? "Sem conta"}${destination ? ` → ${destination.name}` : ` · ${categoryInfo.label}`}`;
            const date = item.invoiceDate ?? item.date;
            const next = filtered[index + 1];
            const detail = [
              item.occurrence ? occurrenceLabel(item) : undefined,
              item.invoiceDate ? "Fatura de " + displayDate(item.invoiceDate)
                : (item.paymentMethod === "credit" ? "Compra em " : "") + displayDate(item.date),
              item.cardId ? cardNames.get(item.cardId) : undefined,
              item.source === "salary" ? "Automático" : undefined,
              item.invoiceDate ? "Compra em " + displayDate(item.occurrence?.startDate ?? item.date) : undefined,
            ].filter(Boolean).join(" · ");
            const balance = endOfDay.get(date);
            return <Fragment key={item.id}><Pressable accessibilityRole="button" accessibilityLabel={selecting ? `Selecionar ${item.description}` : item.source === "salary" ? "Ajustar salário no perfil" : `Editar ${item.description}`}
              accessibilityState={selecting ? { selected: selection.has(item.id), disabled: Boolean(item.source) } : undefined}
              disabled={selecting && Boolean(item.source)}
              onPress={() => selecting ? toggleSelection(item.id) : openTransactionRecord(item)}
              style={[d.row, { paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.line, gap: 10, opacity: selecting && item.source ? 0.4 : 1 }]}>
              {selecting ? <Icon name={selection.has(item.id) ? "checkbox" : "square-outline"} color={c.green} size={24} />
                : item.type === "transfer" && origin ? <BankBadge bankId={origin.bankId} icon={origin.icon} size={36} />
                : <CategoryBadge icon={categoryInfo.icon} color={categoryInfo.color} size={36} subtle />}
              <View style={[d.grow, { gap: 4 }]}>
                <Text numberOfLines={1} style={[d.body, { fontWeight: "600" }]}>{item.description}</Text>
                <Text numberOfLines={1} style={d.muted}>{accountLabel}</Text>
                <Text style={d.muted}>{detail}</Text>
              </View>
              <View style={{ alignItems: "flex-end", maxWidth: "42%", gap: 5 }}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[d.body, d.number, { fontWeight: "600", color: item.type === "income" ? c.green : item.type === "transfer" ? c.purple : c.text }]}>{item.type === "income" ? "+" : item.type === "expense" ? "−" : "↔"} {money(item.amountCents)}</Text>
                <Text style={[d.muted, { fontSize: 11, color: item.status === "pending" ? c.warning : c.muted }]}>{item.status === "pending" ? "Pendente" : item.paymentMethod === "credit" ? "Fatura paga" : item.type === "income" ? "Recebido" : item.type === "transfer" ? "Transferido" : "Pago"}</Text>
              </View>
            </Pressable>
            {balance !== undefined && (next?.invoiceDate ?? next?.date) !== date &&
              <View style={[d.between, { paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8, backgroundColor: c.inset, borderRadius: 10 }]}>
                <Text style={d.muted}>Saldo do dia · {displayDate(date)}</Text>
                <Text style={[d.body, d.number, { fontWeight: "600" }]}>{money(balance)}</Text>
              </View>}
            </Fragment>;
          })}
          </FadeIn>
          {filtered.length > limit && <LedgerButton title="Carregar mais" outline onPress={() => setLimit(limit + 50)} />}
        </> : <View style={{ alignItems: "center", paddingVertical: 30, gap: 16 }}>
          <View style={{ gap: 10, width: "80%", opacity: 0.5 }}>{[1, 2, 3].map((item) => <View key={item} style={[d.row, { opacity: 1 / item }]}><View style={{ width: 35, height: 35, borderRadius: 10, backgroundColor: c.inset }} /><View style={[d.grow, { gap: 6 }]}><View style={{ height: 10, width: "70%", borderRadius: 8, backgroundColor: c.inset }} /><View style={{ height: 8, width: "40%", borderRadius: 8, backgroundColor: c.inset }} /></View></View>)}</View>
          <Text style={[d.body, { fontWeight: "600", textAlign: "center" }]}>{hasFilters ? "Nenhum lançamento para estes filtros" : "Nenhum lançamento no período"}</Text>
          <Text style={[d.muted, { textAlign: "center" }]}>{hasFilters ? "Altere os filtros ou escolha outro período." : "Adicione um lançamento ou escolha outro período."}</Text>
          <View style={{ width: "100%" }}><LedgerButton title={hasFilters ? "Limpar filtros" : "Adicionar lançamento"} outline onPress={() => hasFilters ? clearFilters() : router.push("/transaction")} /></View>
        </View>}
      </View>
      {data.transactions.some((item) => item.paymentMethod === "credit") && <View style={d.panel}>
        <View style={d.row}><Icon name="card-outline" color={c.purple} /><Text style={[d.body, { fontWeight: "600" }]}>Dívidas para o próximo mês</Text></View>
        <Text style={d.muted}>Fatura de {monthLabel(shiftMonth(debtMonth, 1))}</Text><Text style={[d.heading, d.number]}>{money(debt.nextCents)}</Text>
        <Text style={d.muted}>A pagar neste mês: {money(debt.currentCents)}</Text>
        {debt.overdueCents > 0 && <Text style={[d.muted, { color: c.red }]}>Meses anteriores em aberto: {money(debt.overdueCents)}</Text>}
        {debt.nextCents > 0 && <LedgerButton title="Ver próxima fatura" outline onPress={() => { changePeriod("month"); setMonth(shiftMonth(debtMonth, 1)); }} />}
      </View>}
    </LedgerScreen>
  );
}
