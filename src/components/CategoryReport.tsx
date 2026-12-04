import { useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { categoryIcons, categoryLabel } from "../lib/categories";
import { categoryReport, emptyReportFilters, type ReportDateBasis, type ReportFilters } from "../lib/finance-reports";
import { useFinance } from "../state/FinanceProvider";
import { BankBadge, LedgerButton, LedgerIconButton, useLedgerTheme } from "./ledger-ui";
import { SpendingChart } from "./OverviewSpending";
import { CategoryBadge, Icon } from "./ui";

const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
type CategoryGroup = ReturnType<typeof categoryReport>["expenses"][number];

function toggle<T>(items: T[], value: T) {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
}

function FilterOption({ title, selected, onPress, icon }: {
  title: string; selected: boolean; onPress: () => void; icon?: ReactNode;
}) {
  const { c, d } = useLedgerTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={title} aria-checked={selected}
      accessibilityState={{ checked: selected }} onPress={onPress}
      style={({ pressed }) => [d.row, d.chip, selected && d.activeChip, { justifyContent: "flex-start", opacity: pressed ? 0.7 : 1, maxWidth: "100%" }]}>
      {icon ?? <Icon name={selected ? "checkbox" : "square-outline"} size={19} color={selected ? c.green : c.muted} />}
      <Text style={[d.body, { flexShrink: 1 }]}>{title}</Text>
      {icon && selected && <Icon name="checkmark" size={16} color={c.green} />}
    </Pressable>
  );
}

function FilterSheet({ draft, setDraft, onClose, onApply }: {
  draft: ReportFilters; setDraft: (value: ReportFilters) => void; onClose: () => void; onApply: () => void;
}) {
  const { data } = useFinance();
  const { c, d } = useLedgerTheme();
  const inline = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
  const allSelected = data.categories.length === draft.categories.length;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: "#0000009E", padding: 14 }}>
        <View accessibilityViewIsModal aria-modal role="dialog" accessibilityLabel="Filtros do relatório"
          style={[d.panel, { maxHeight: "90%", width: "100%", maxWidth: 790, alignSelf: "center", padding: 16, gap: 12 }]}>
          <View style={d.between}>
            <Text accessibilityRole="header" style={d.heading}>Filtros</Text>
            <LedgerIconButton label="Fechar filtros" icon="close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 20, paddingBottom: 10 }}>
            <View style={{ gap: 10 }}>
              <View style={d.between}>
                <Text style={d.label}>Categorias</Text>
                <Pressable accessibilityRole="button" onPress={() => setDraft({ ...draft, categories: allSelected ? [] : data.categories.map(({ id }) => id) })}
                  style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text style={[d.body, { color: c.green }]}>{allSelected ? "Limpar categorias" : "Selecionar todas"}</Text>
                </Pressable>
              </View>
              <View style={inline}>{data.categories.map((item) => (
                <FilterOption key={item.id} title={categoryLabel(item, data.categories)} selected={draft.categories.includes(item.id)}
                  icon={<CategoryBadge icon={item.icon} color={categoryIcons[item.icon].color} size={25} />}
                  onPress={() => setDraft({ ...draft, categories: toggle(draft.categories, item.id) })} />
              ))}</View>
            </View>
            <View style={{ gap: 10 }}>
              <Text style={d.label}>Contas e cartões</Text>
              <View style={inline}>
                {data.accounts.map((account) => (
                  <FilterOption key={account.id} title={account.name} selected={draft.accounts.includes(account.id)}
                    icon={<BankBadge bankId={account.bankId} icon={account.icon} size={25} />}
                    onPress={() => setDraft({ ...draft, accounts: toggle(draft.accounts, account.id) })} />
                ))}
                {data.cards.map((card) => (
                  <FilterOption key={`card:${card.id}`} title={card.name} selected={draft.cards.includes(card.id)}
                    icon={<Icon name={card.icon} color={c.purple} size={20} />}
                    onPress={() => setDraft({ ...draft, cards: toggle(draft.cards, card.id) })} />
                ))}
                {data.transactions.some((item) => !item.accountId) && (
                  <FilterOption title="Sem conta vinculada" selected={draft.accounts.includes("")}
                    onPress={() => setDraft({ ...draft, accounts: toggle(draft.accounts, "") })} />
                )}
              </View>
              {!data.accounts.length && !data.cards.length && !data.transactions.length && <Text style={d.muted}>Nenhuma conta ou cartão cadastrado.</Text>}
            </View>
            <View style={{ gap: 10 }}>
              <Text style={d.label}>Status do pagamento</Text>
              <View style={inline}>
                <FilterOption title="Pagos e recebidos" selected={draft.status.includes("paid")}
                  onPress={() => setDraft({ ...draft, status: toggle(draft.status, "paid") })} />
                <FilterOption title="Pendentes" selected={draft.status.includes("pending")}
                  onPress={() => setDraft({ ...draft, status: toggle(draft.status, "pending") })} />
              </View>
            </View>
          </ScrollView>
          <View style={d.between}>
            <LedgerButton title="Limpar filtros" outline onPress={() => setDraft(emptyReportFilters)} />
            <LedgerButton title="Aplicar seleção" onPress={onApply} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function CategoryBreakdown({ title, groups, showBars }: { title: string; groups: CategoryGroup[]; showBars: boolean }) {
  const { c, d } = useLedgerTheme();
  const { money, data } = useFinance();
  const hidden = data.settings.hideAmounts;
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const chart = groups.slice(0, 7);
  const rest = total - chart.reduce((sum, group) => sum + group.total, 0);
  const segments = rest > 0 ? [...chart, { color: c.muted, total: rest }] : chart;
  return (
    <View style={d.panel}>
      <Text accessibilityRole="header" style={d.heading}>{title}</Text>
      {groups.length ? (
        <View style={[d.between, { alignItems: "flex-start" }]}>
          <View style={{ flexGrow: 1, flexBasis: 240, gap: 0 }}>
            {groups.map((group) => (
              <View key={group.id} style={{ borderBottomWidth: 1, borderColor: c.line, paddingVertical: 9, gap: 5 }}>
                <View style={[d.row, { gap: 8 }]}>
                  <CategoryBadge icon={group.icon} color={group.color} size={30} />
                  <Text style={[d.body, d.grow]}>{group.label}</Text>
                  <View style={{ alignItems: "flex-end", maxWidth: "44%" }}>
                    <Text style={[d.body, d.number]}>{money(group.total)}</Text>
                    {!hidden && <Text style={d.muted}>{percent.format(group.total / total)}</Text>}
                  </View>
                </View>
                {showBars && !hidden && <View style={{ backgroundColor: c.inset, height: 6, borderRadius: 5, overflow: "hidden" }}>
                  <View style={{ width: `${100 * group.total / total}%`, height: 6, backgroundColor: group.color }} />
                </View>}
              </View>
            ))}
            <View style={[d.between, { paddingTop: 12 }]}><Text style={d.label}>Total</Text><Text style={[d.heading, d.number]}>{money(total)}</Text></View>
          </View>
          {!showBars && !hidden && <View style={{ alignItems: "center", padding: 10, flexGrow: 1 }}>
            <SpendingChart groups={segments} total={total} label={`Distribuição de ${title.toLowerCase()} por categoria`} />
            {rest > 0 && <Text style={[d.muted, { marginTop: 10 }]}>Demais categorias · {percent.format(rest / total)}</Text>}
          </View>}
        </View>
      ) : <Text style={d.muted}>Nenhum lançamento corresponde aos filtros neste mês.</Text>}
    </View>
  );
}

export function CategoryReport() {
  const { c, d } = useLedgerTheme();
  const { data, month, today } = useFinance();
  const [filters, setFilters] = useState(emptyReportFilters);
  const [draft, setDraft] = useState<ReportFilters | null>(null);
  const [basis, setBasis] = useState<ReportDateBasis>("entry");
  const [showBars, setShowBars] = useState(false);
  const count = filters.categories.length + filters.accounts.length + filters.cards.length + filters.status.length;
  const { expenses, income } = useMemo(() => categoryReport(data, month, today, basis, filters), [data, month, today, basis, filters]);
  return (
    <>
      <View style={d.panel}>
        <View style={d.between}>
          <Text accessibilityRole="header" style={d.heading}>Distribuição por categoria</Text>
          <LedgerButton title={count ? `Filtros (${count})` : "Filtros"} icon="options-outline" outline onPress={() => setDraft(filters)} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={d.label}>Data dos gastos no cartão</Text>
          <View style={[d.row, { flexWrap: "wrap" }]}>
            {([["entry", "Data da compra ou parcela"], ["invoice", "Data da fatura"]] as const).map(([value, label]) => (
              <Pressable key={value} accessibilityRole="button" accessibilityLabel={label} aria-pressed={basis === value}
                onPress={() => setBasis(value)} style={[d.chip, basis === value && d.activeChip]}><Text style={d.body}>{label}</Text></Pressable>
            ))}
          </View>
        </View>
        {!data.settings.hideAmounts && <View style={[d.row, { flexWrap: "wrap" }]}>
          <LedgerIconButton label="Gráfico de rosca" icon="pie-chart-outline" active={!showBars} onPress={() => setShowBars(false)} />
          <LedgerIconButton label="Gráfico de barras" icon="bar-chart-outline" active={showBars} onPress={() => setShowBars(true)} />
          <Text style={[d.muted, { color: c.muted }]}>{showBars ? "Barras" : "Rosca"}</Text>
        </View>}
      </View>
      <CategoryBreakdown title="Despesas" groups={expenses} showBars={showBars} />
      <CategoryBreakdown title="Receitas" groups={income} showBars={showBars} />
      {draft && <FilterSheet draft={draft} setDraft={setDraft} onClose={() => setDraft(null)}
        onApply={() => { setFilters(draft); setDraft(null); }} />}
    </>
  );
}
