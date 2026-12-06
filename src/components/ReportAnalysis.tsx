import { router } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { answerReport, reportGrants, type ReportAnswer, type ReportPreset, type ReportRequest } from "../lib/finance-reports";
import { analysisShortcuts } from "../lib/finan-ai/analysis-shortcuts";
import { AI_LIMITS, hasAiPermission } from "../lib/finan-ai/types";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { FinanAIChatBubble, FinanAIComposer } from "./FinanAIChatParts";
import { FinanAIReportExport } from "./FinanAIReportExport";
import { LedgerButton, LedgerError, useLedgerTheme } from "./ledger-ui";
import { Icon } from "./ui";

const presets = [
  { id: "monthly", title: "Raio-X do mês", detail: "Receitas, despesas e o que mudou" },
  { id: "year", title: "Meu ano", detail: "Totais e evolução por mês" },
  { id: "years", title: "Comparar anos", detail: "Mesmo período do ano anterior" },
  { id: "fixed", title: "Despesas fixas", detail: "Quanto sai em gastos recorrentes" },
  { id: "invoices", title: "Fatura e parcelas", detail: "Compromissos dos próximos meses" },
  ...analysisShortcuts,
] as const satisfies readonly { id: ReportPreset; title: string; detail: string }[];

const questions = [
  "O que mais pesou na última fatura?",
  "Estou dentro dos meus limites de gastos?",
] as const;

type Turn = { id: number; text: string; request: ReportRequest; month: string };

function AnalysisAnswer({ answer, onChat }: { answer: ReportAnswer; onChat?: () => void }) {
  const { c, d } = useLedgerTheme();
  const { data, money } = useFinance();
  const [chartOpen, setChartOpen] = useState(false);
  const { chart, rows = [] } = answer;
  const largest = chart ? Math.max(0, ...chart.bars.map(({ cents }) => Math.abs(cents))) : 0;
  const canShowChart = !data.settings.hideAmounts && chart && largest > 0;
  return (
    <View style={[d.panel, styles.answer]}>
      <Text style={d.muted}>Finan AI</Text>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={d.heading}>{answer.title}</Text>
      <Text style={d.body}>{answer.text}</Text>
      {rows.length > 0 && <View>{rows.map((row, index) => (
        <View key={index} style={[d.between, { paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line }]}>
          <Text style={[d.body, d.grow]}>{row.label}</Text>
          <Text style={[d.body, d.number]}>{row.cents === undefined ? row.value : money(row.cents)}</Text>
        </View>
      ))}</View>}
      {canShowChart && (
        <Pressable accessibilityRole="button" accessibilityLabel={chartOpen ? "Ocultar gráfico" : "Ver gráfico"}
          accessibilityState={{ expanded: chartOpen }} onPress={() => setChartOpen((current) => !current)}
          style={[d.row, styles.control]}>
          <Icon name="bar-chart-outline" size={17} color={c.green} />
          <Text style={[d.body, { color: c.green }]}>{chartOpen ? "Ocultar gráfico" : "Ver gráfico"}</Text>
        </Pressable>
      )}
      {canShowChart && chartOpen && (
        <View style={{ gap: 11 }} accessibilityLabel={chart.title}>
          <Text accessibilityRole="header" style={d.label}>{chart.title}</Text>
          {chart.bars.map(({ label, cents, tone }, index) => (
            <View key={index} accessible accessibilityLabel={`${label}, ${money(cents)}`} style={{ gap: 4 }}>
              <View style={d.between}><Text style={[d.muted, d.grow]}>{label}</Text><Text style={[d.muted, d.number]}>{money(cents)}</Text></View>
              <View style={{ borderRadius: 5, height: 6, backgroundColor: c.inset, overflow: "hidden" }}>
                <View style={{ width: `${Math.abs(cents) / largest * 100}%`, height: 6, backgroundColor: c[tone] }} />
              </View>
            </View>
          ))}
        </View>
      )}
      {!answer.missingAccess && (
        <View style={[d.row, { flexWrap: "wrap" }]}>
          <FinanAIReportExport card={answer} />
          {onChat && <LedgerButton title="Consultar no Finan AI" icon="chatbubble-outline" outline onPress={onChat} />}
        </View>
      )}
    </View>
  );
}

function ReportTurn({ turn }: { turn: Turn }) {
  const { data, today } = useFinance();
  const { state: { permissions } } = useFinanAI();
  const answer = useMemo(() => answerReport(data, permissions, turn.request, turn.month, today),
    [data, permissions, turn, today]);
  const request = turn.request;
  const shortcut = "preset" in request ? analysisShortcuts.find(({ id }) => id === request.preset) : undefined;

  return (
    <>
      <FinanAIChatBubble text={turn.text} fromUser />
      <AnalysisAnswer answer={answer} onChat={shortcut ? () => router.navigate({
        pathname: "/assistant", params: { view: "chat", analysis: shortcut.id, period: turn.month },
      }) : undefined} />
    </>
  );
}

export function ReportAnalysis() {
  const { c, d } = useLedgerTheme();
  const { month } = useFinance();
  const { state: { permissions }, setPermissions, busy, ready, error } = useFinanAI();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [showAnalyses, setShowAnalyses] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextId = useRef(0);
  const scrollToTurn = useRef<number | null>(null);
  const canReadReports = hasAiPermission(permissions, "reports");
  const canAuthorize = reportGrants.some((scope) => !hasAiPermission(permissions, scope));

  function submit(request: ReportRequest, text: string) {
    if (!ready || busy) return;
    const id = nextId.current++;
    scrollToTurn.current = id;
    setTurns((current) => [...current, { id, text, request, month }]);
    setShowAnalyses(false);
  }

  function ask(question: string) {
    const text = question.trim().slice(0, AI_LIMITS.input);
    if (text) submit({ question: text }, text);
  }

  return (
    <>
      <ScrollView ref={scroll} style={styles.fill} accessibilityLabel="Conversa do Modo IA"
        keyboardShouldPersistTaps="handled" contentContainerStyle={styles.messages}>
        {turns.length === 0 && (
          <View style={styles.welcome}>
            <View style={[styles.logo, { backgroundColor: c.softGreen }]}>
              <Icon name="sparkles-outline" color={c.green} size={25} />
            </View>
            <Text accessibilityRole="header" style={d.heading}>O que você quer analisar?</Text>
            <Text style={d.muted}>Consulte gastos, saldos e faturas do mês selecionado.</Text>
          </View>
        )}
        {turns.map((turn) => (
          <View key={turn.id} style={styles.turn} onLayout={({ nativeEvent: { layout } }) => {
            if (scrollToTurn.current !== turn.id) return;
            scrollToTurn.current = null;
            requestAnimationFrame(() => scroll.current?.scrollTo({ y: layout.y, animated: true }));
          }}>
            <ReportTurn turn={turn} />
          </View>
        ))}
      </ScrollView>
      <FinanAIComposer input={input} onChange={setInput} disabled={!ready || busy}
        placeholder="Pergunte sobre seu dinheiro" onSend={() => { ask(input); setInput(""); }}>
        <LedgerError text={error} />
        <View style={styles.shortcuts}>
          <Pressable accessibilityRole="button" accessibilityLabel="Análises" accessibilityState={{ expanded: showAnalyses }}
            onPress={() => setShowAnalyses((current) => !current)} style={[d.row, styles.control]}>
            <Icon name="bar-chart-outline" size={17} color={c.green} />
            <Text style={d.body}>Análises</Text>
            <Icon name={showAnalyses ? "chevron-up" : "chevron-down"} size={16} color={c.muted} />
          </Pressable>
          {canAuthorize && (
            <Pressable accessibilityRole="button" accessibilityHint="Permite a leitura local de lançamentos, saldos, contas, cartões, faturas, categorias e limite mensal."
              disabled={!ready || busy} style={[d.row, styles.control]}
              onPress={() => void setPermissions(permissions.mode === "assisted" ? "assisted" : "read", [...permissions.grants, ...reportGrants])}>
              <Icon name="shield-checkmark-outline" size={17} color={c.green} />
              <Text style={d.body}>{canReadReports ? "Autorizar todas as análises" : "Autorizar leitura para relatórios"}</Text>
            </Pressable>
          )}
        </View>
        {showAnalyses && (
          <ScrollView horizontal keyboardShouldPersistTaps="handled" accessibilityLabel="Atalhos de análise"
            contentContainerStyle={styles.presets}>
            {questions.map((question) => (
              <Pressable key={question} accessibilityRole="button" accessibilityLabel={question}
                disabled={!ready || busy} onPress={() => ask(question)} style={[d.chip, styles.preset]}>
                <Text style={d.body}>{question}</Text>
              </Pressable>
            ))}
            {presets.map(({ id, title, detail }) => (
              <Pressable key={id} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail}
                disabled={!ready || busy} onPress={() => submit({ preset: id }, title)} style={[d.chip, styles.preset]}>
                <Text style={d.body}>{title}</Text>
                <Text style={d.muted}>{detail}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </FinanAIComposer>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  messages: { width: "100%", maxWidth: 900, alignSelf: "center", padding: 14, paddingBottom: 20, gap: 18 },
  welcome: { alignSelf: "flex-start", width: "100%", maxWidth: 560, padding: 6, gap: 8 },
  logo: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  turn: { gap: 8 },
  answer: { width: "100%", maxWidth: 620, borderRadius: 15, padding: 14, gap: 8 },
  control: { minHeight: 44, gap: 6, paddingHorizontal: 4 },
  presets: { gap: 8, paddingBottom: 4 },
  preset: { width: 185, gap: 3 },
});
