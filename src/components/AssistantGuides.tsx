import { Link, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { assistantMonth } from "../lib/assistant";
import { hasAiPermission } from "../lib/finan-ai/types";
import { parseMoney } from "../lib/finance";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { LedgerField, LedgerIconButton, LedgerMonthPicker, LedgerScreen, useLedgerTheme } from "./ledger-ui";
import { useNavigationLayout } from "./navigation-layout";
import { Icon, type IconName } from "./ui";

const priorities = {
  start: {
    title: "Comece pelos lançamentos",
    detail: "Registre receitas e despesas para descobrir para onde vai seu dinheiro e planejar o mês.",
    action: "Novo lançamento",
    href: "/transaction",
  },
  income: {
    title: "Confira as receitas do mês",
    detail: "Você já tem despesas registradas. Inclua o que recebeu e o que ainda espera receber para completar a previsão.",
    action: "Registrar receita",
    href: { pathname: "/transaction", params: { type: "income" } },
  },
  deficit: {
    title: "As despesas superam as receitas",
    detail: "Confira os valores previstos, separe as despesas essenciais e veja o que pode reduzir ou adiar.",
    action: "Revisar gastos",
    href: "/overview",
  },
  budget: {
    title: "Os gastos atingiram o limite mensal",
    detail: "Considere as despesas pendentes e revise as próximas compras antes de assumir novos compromissos.",
    action: "Ver limite e gastos",
    href: "/overview",
  },
  pending: {
    title: "Organize os próximos pagamentos",
    detail: "Confira os vencimentos na Agenda e separe o necessário antes de destinar a sobra a uma meta.",
    action: "Abrir Agenda",
    href: "/agenda",
  },
  review: {
    title: "Revise o fechamento do mês",
    detail: "Confira se faltam contas no mês. Se sobrar dinheiro depois dos pagamentos, escolha um valor que caiba no orçamento para guardar.",
    action: "Ver minhas metas",
    href: "/goals",
  },
} as const satisfies Record<string, { title: string; detail: string; action: string; href: Href }>;

const guides = [
  {
    id: "spending",
    icon: "pie-chart-outline",
    title: "Como usar melhor meu dinheiro?",
    detail: "Separe os gastos essenciais, como moradia e alimentação, das despesas que você pode ajustar. Entre os gastos que podem mudar, comece pelo que mais pesa e teste um corte que consiga manter no próximo mês.",
    links: [{ label: "Conferir gastos por categoria", href: "/overview" }],
  },
  {
    id: "debt",
    icon: "calendar-outline",
    title: "Como lidar com dívidas?",
    detail: "Liste valores, vencimentos e o custo efetivo total (CET) de cada dívida. Preserve as despesas essenciais e compare o custo total das propostas antes de renegociar.",
    links: [
      { label: "Conferir vencimentos na Agenda", href: "/agenda" },
      { label: "Educação financeira · Banco Central", href: "https://www.bcb.gov.br/meubc/faqs/s/educacao-financeira-sub" },
    ],
  },
  {
    id: "reserve",
    icon: "shield-checkmark-outline",
    title: "Quanto guardar para imprevistos?",
    detail: "Some o que você precisa para cobrir um mês de despesas essenciais e escolha quantos meses quer proteger. Para a reserva, priorize baixo risco e facilidade de resgate.",
    links: [
      { label: "Acompanhar uma meta de reserva", href: "/goals" },
      { label: "Como lidar com imprevistos · Banco Central", href: "https://www.bcb.gov.br/cidadaniafinanceira/lidando-imprevistos" },
    ],
  },
  {
    id: "investment",
    icon: "trending-up-outline",
    title: "Como comparar aplicações?",
    detail: "Comece pelo objetivo e pela data em que vai precisar do dinheiro. Compare prazo de resgate, risco e quanto sobra do rendimento depois de impostos e taxas.",
    links: [
      { label: "Títulos públicos · CVM", href: "https://www.gov.br/investidor/pt-br/investir/tipos-de-investimentos/titulos-publicos" },
      { label: "CDB e poupança · CVM", href: "https://www.gov.br/investidor/pt-br/investir/tipos-de-investimentos/titulos-bancarios" },
    ],
  },
] as const satisfies readonly {
  id: string; icon: IconName; title: string; detail: string;
  links: readonly { label: string; href: Href }[];
}[];

const investmentOptions = [
  { title: "Tesouro Selic", detail: "Título público que acompanha a Selic. Confira o horário de resgate e o preço em caso de venda antecipada." },
  { title: "CDB com liquidez diária", detail: "Título emitido por um banco. Verifique a carência, o prazo de resgate e as condições de cobertura do FGC." },
  { title: "Poupança", detail: "Permite sacar o valor guardado. O rendimento do período é creditado na data de aniversário do depósito." },
] as const;

export function AssistantGuides({ onBack }: { onBack: () => void }) {
  const { c, d } = useLedgerTheme();
  const { contentWidth } = useNavigationLayout();
  const { data, monthlyItems, money, demo } = useFinance();
  const { state: { permissions } } = useFinanAI();
  const canAnalyze = hasAiPermission(permissions, "transactions");
  const monthlyBudgetCents = hasAiPermission(permissions, "budget") ? data.settings.monthlyBudgetCents : 0;
  const month = useMemo(
    () => canAnalyze ? assistantMonth(monthlyItems, data.categories, monthlyBudgetCents) : null,
    [canAnalyze, monthlyItems, data.categories, monthlyBudgetCents],
  );
  const priority = month && priorities[month.priority];
  const [expanded, setExpanded] = useState<(typeof guides)[number]["id"] | null>(null);
  const wide = canAnalyze && contentWidth >= 880;

  return (
    <LedgerScreen maxWidth={1080}>
      <View style={d.between}>
        <View style={[d.row, styles.header]}>
          <LedgerIconButton label="Voltar à conversa" icon="arrow-back" onPress={onBack} />
          <View style={d.grow}>
            <Text accessibilityRole="header" style={d.title}>Guias financeiros</Text>
            <Text style={d.body}>Organize seus gastos e planeje o que guardar.</Text>
          </View>
        </View>
        {canAnalyze && <View style={{ width: wide ? 250 : "100%" }}><LedgerMonthPicker /></View>}
      </View>
      <View style={[styles.columns, wide && { flexDirection: "row", alignItems: "flex-start" }]}>
        {month && priority && <View style={[styles.column, wide && d.grow]}>
          <View style={[d.panel, styles.summary, { backgroundColor: c.navy, borderColor: c.navy }]}>
            <Text accessibilityRole="header" style={[d.heading, styles.summaryValue]}>Orçamento do mês</Text>
            <View style={styles.metrics}>
              {[
                { label: "Receitas", cents: month.incomeCents },
                { label: "Despesas", cents: month.expenseCents },
                { label: "Saldo previsto", cents: month.projectedCents },
              ].map(({ label, cents }) => (
                <View key={label} style={styles.metric}>
                  <Text style={[d.muted, styles.summaryLabel]}>{label}</Text>
                  <Text style={[d.body, d.number, styles.summaryValue]}>{money(cents)}</Text>
                </View>
              ))}
            </View>
            <Text style={[d.muted, styles.summaryLabel]}>
              Considera os lançamentos realizados e pendentes do mês.
            </Text>
          </View>
          <View style={[d.panel, styles.priority]}>
            <Text style={[d.label, { color: c.green }]}>Próximo passo</Text>
            <Text accessibilityRole="header" style={d.heading}>{priority.title}</Text>
            <Text style={d.body}>{priority.detail}</Text>
            {month.largestExpense && (
              <Text style={d.muted}>
                Maior categoria de gastos · {month.largestExpense.label} · {money(month.largestExpense.total)}
              </Text>
            )}
            <AssistantLink label={priority.action} href={priority.href} />
          </View>
        </View>}
        <View style={[styles.column, wide && d.grow]}>
          <Text accessibilityRole="header" style={d.heading}>Guias práticos</Text>
          <View style={styles.guideList}>
            {guides.map((guide) => {
              const open = expanded === guide.id;
              return (
                <View key={guide.id} style={[styles.guide, { borderColor: open ? c.green : c.line, backgroundColor: c.surface }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={guide.title} accessibilityState={{ expanded: open }}
                    aria-expanded={open}
                    onPress={() => setExpanded(open ? null : guide.id)}
                    style={({ pressed }) => [d.row, styles.guideButton, { backgroundColor: open || pressed ? c.softGreen : c.surface }]}>
                    <Icon name={guide.icon} color={c.green} size={21} />
                    <Text style={[d.body, d.grow, styles.strong]}>{guide.title}</Text>
                    <Icon name={open ? "chevron-up" : "chevron-down"} color={c.muted} size={17} />
                  </Pressable>
                  {open && (
                    <View style={styles.guideContent}>
                      <Text style={d.body}>{guide.detail}</Text>
                      {guide.id === "reserve" && <ReserveEstimate key={String(demo)} />}
                      {guide.id === "investment" && investmentOptions.map(({ title, detail }) => (
                        <View key={title} style={[styles.option, { backgroundColor: c.inset }]}>
                          <Text style={[d.body, styles.strong]}>{title}</Text>
                          <Text style={d.muted}>{detail}</Text>
                        </View>
                      ))}
                      {guide.links.map(({ label, href }) => <AssistantLink key={label} href={href} label={label} />)}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </LedgerScreen>
  );
}

function ReserveEstimate() {
  const { c, d } = useLedgerTheme();
  const { money, data } = useFinance();
  const [expenses, setExpenses] = useState("");
  const [months, setMonths] = useState(3);
  const monthlyCents = parseMoney(expenses);

  return (
    <View style={[styles.reserve, { backgroundColor: c.inset }]}>
      <LedgerField label="Despesas essenciais por mês (R$)" value={expenses} onChangeText={setExpenses}
        placeholder="Ex.: 2.500,00" autoComplete="off" inputMode="decimal" maxLength={20}
        secureTextEntry={data.settings.hideAmounts} />
      <Text style={d.label}>Meses de despesas a cobrir</Text>
      <View style={styles.metrics}>
        {[3, 6, 12].map((duration) => (
          <Pressable key={duration} accessibilityRole="button" accessibilityLabel={`${duration} meses`}
            accessibilityState={{ selected: duration === months }} onPress={() => setMonths(duration)}
            style={({ pressed }) => [d.chip, duration === months && d.activeChip, pressed && { opacity: 0.75 }]}>
            <Text style={[d.body, duration === months && { color: c.green, fontWeight: "600" }]}>{duration}</Text>
          </Pressable>
        ))}
      </View>
      {expenses.trim() !== "" && (
        <Text accessibilityLiveRegion="polite" style={[d.body, { color: monthlyCents ? c.green : c.muted }]}>
          {monthlyCents ? `Reserva estimada de ${money(monthlyCents * months)}` : "Informe um valor maior que zero."}
        </Text>
      )}
    </View>
  );
}

function AssistantLink({ href, label }: { href: Href; label: string }) {
  const { c, d } = useLedgerTheme();
  const external = typeof href === "string" && href.startsWith("https://");
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={label} style={styles.link}>
        <Text style={[d.body, styles.strong, { color: c.green, flexShrink: 1 }]}>{label}</Text>
        <Icon name={external ? "open-outline" : "arrow-forward"} size={16} color={c.green} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  header: { flexGrow: 1, flexShrink: 1 },
  columns: { gap: 20 },
  column: { gap: 14, minWidth: 0 },
  summary: { gap: 14 },
  summaryLabel: { color: "#C5DED5" },
  summaryValue: { color: "#FFFFFF", fontWeight: "700" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { flexGrow: 1, flexBasis: 88, gap: 2 },
  priority: { gap: 8 },
  strong: { fontWeight: "600" },
  guideList: { gap: 8 },
  guide: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  guideButton: { paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  guideContent: { gap: 10, padding: 14 },
  option: { padding: 10, gap: 2, borderRadius: 10 },
  reserve: { padding: 12, gap: 8, borderRadius: 12 },
  link: { flexDirection: "row", alignItems: "center", minHeight: 44, alignSelf: "flex-start", maxWidth: "100%", gap: 6 },
});
