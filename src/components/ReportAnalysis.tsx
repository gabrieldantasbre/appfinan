import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { answerReport, reportGrants, type ReportAnswer, type ReportPreset, type ReportRequest } from "../lib/finance-reports";
import { AI_LIMITS, hasAiPermission } from "../lib/finan-ai/types";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { LedgerButton, LedgerError, LedgerIconButton, useLedgerTheme } from "./ledger-ui";
import { Icon } from "./ui";

const presets = [
  { id: "monthly", title: "Raio-X do mês", detail: "Receitas, despesas e o que mudou" },
  { id: "year", title: "Meu ano", detail: "Totais e evolução por mês" },
  { id: "years", title: "Comparar anos", detail: "Mesmo período do ano anterior" },
  { id: "fixed", title: "Despesas fixas", detail: "Quanto sai em gastos recorrentes" },
  { id: "invoices", title: "Fatura e parcelas", detail: "Compromissos dos próximos meses" },
] as const satisfies readonly { id: ReportPreset; title: string; detail: string }[];

const questions = [
  "O que mais pesou na última fatura?",
  "Estou dentro dos meus limites de gastos?",
] as const;

function AnalysisAnswer({ answer }: { answer: ReportAnswer }) {
  const { c, d } = useLedgerTheme();
  const { data, money } = useFinance();
  const { chart, rows = [] } = answer;
  const largest = chart && Math.max(1, ...chart.bars.map(({ cents }) => Math.abs(cents)));
  return (
    <View style={d.panel}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={d.heading}>{answer.title}</Text>
      <Text style={d.body}>{answer.text}</Text>
      {rows.length > 0 && <View>{rows.map((row, index) => (
        <View key={index} style={[d.between, { paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line }]}>
          <Text style={[d.body, d.grow]}>{row.label}</Text>
          <Text style={[d.body, d.number]}>{row.cents === undefined ? row.value : money(row.cents)}</Text>
        </View>
      ))}</View>}
      {!data.settings.hideAmounts && chart && largest && (
        <View style={{ gap: 11 }} accessibilityLabel={chart.title}>
          <Text accessibilityRole="header" style={d.label}>{chart.title}</Text>
          {chart.bars.map(({ label, cents, tone }, index) => (
            <View key={index} accessible accessibilityLabel={`${label}, ${money(cents)}`} style={{ gap: 4 }}>
              <View style={d.between}><Text style={[d.muted, d.grow]}>{label}</Text><Text style={[d.muted, d.number]}>{money(cents)}</Text></View>
              <View style={{ borderRadius: 5, height: 6, backgroundColor: c.inset, overflow: "hidden" }}>
                <View style={{ width: `${Math.abs(cents) / largest * 100}%`, height: 6, backgroundColor: cents < 0 ? c.red : c[tone] }} />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function ReportAnalysis() {
  const { c, d } = useLedgerTheme();
  const { data, month, today } = useFinance();
  const { state: { permissions }, setPermissions, busy, error } = useFinanAI();
  const [input, setInput] = useState("");
  const [request, setRequest] = useState<ReportRequest | null>(null);
  const answer = useMemo(() => request ? answerReport(data, permissions, request, month, today) : null,
    [data, permissions, request, month, today]);
  const hasBaseAccess = hasAiPermission(permissions, "reports");
  const canAuthorize = reportGrants.some((scope) => !hasAiPermission(permissions, scope));
  const ask = (question: string) => { if (question.trim()) setRequest({ question }); };
  const openPermissions = () => router.navigate({ pathname: "/assistant", params: { view: "settings" } });

  return (
    <>
      <View style={[d.panel, { alignItems: "center", gap: 18, paddingVertical: 28 }]}>
        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: c.softGreen, alignItems: "center", justifyContent: "center" }}>
          <Icon name="sparkles-outline" color={c.green} size={24} />
        </View>
        <View style={{ maxWidth: 600, gap: 7 }}>
          <Text accessibilityRole="header" style={[d.heading, { textAlign: "center" }]}>Pergunte sobre seu dinheiro</Text>
          <Text style={[d.body, { textAlign: "center" }]}>
            O Modo IA lê seus lançamentos, contas e cartões e responde com números, gráficos e o que mudou.
          </Text>
        </View>
        <View style={[d.input, d.row, { width: "100%", maxWidth: 610, paddingVertical: 5, paddingRight: 6, borderColor: c.green }]}>
          <TextInput accessibilityLabel="Pergunta para o Modo IA" placeholder="Onde estou gastando mais?"
            placeholderTextColor={c.muted} value={input} onChangeText={setInput} maxLength={AI_LIMITS.input}
            onSubmitEditing={() => ask(input)} returnKeyType="send" secureTextEntry={data.settings.hideAmounts}
            autoComplete="off" style={[d.body, d.grow, { minHeight: 44 }]} />
          <LedgerIconButton label="Analisar pergunta" icon="arrow-forward" active disabled={!input.trim()} onPress={() => ask(input)} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, width: "100%", maxWidth: 780 }}>
          {presets.map(({ id, title, detail }) => {
            const selected = request !== null && "preset" in request && request.preset === id;
            return <Pressable key={id} accessibilityRole="button" accessibilityLabel={title} aria-pressed={selected}
              onPress={() => setRequest({ preset: id })}
              style={({ pressed }) => [d.chip, { flexBasis: 118, flexGrow: 1, alignItems: "flex-start", justifyContent: "flex-start",
                padding: 12, gap: 4, backgroundColor: c.background }, (selected || pressed) && d.activeChip]}>
              <Text style={[d.body, { fontWeight: "600" }]}>{title}</Text>
              <Text style={d.muted}>{detail}</Text>
            </Pressable>;
          })}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, width: "100%" }}>
          {questions.map((question) => (
            <Pressable key={question} accessibilityRole="button" accessibilityLabel={question} onPress={() => ask(question)}
              style={[d.chip, d.row, { gap: 6, maxWidth: "100%" }]}>
              <Text style={[d.muted, { flexShrink: 1 }]}>{question}</Text>
              <Icon name="arrow-forward-outline" size={15} color={c.green} />
            </Pressable>
          ))}
        </View>
        <LedgerError text={error} />
        {(!hasBaseAccess || answer?.missingAccess) && canAuthorize ? (
          <View style={{ maxWidth: 520, width: "100%", gap: 8 }}>
            <Text style={[d.muted, { textAlign: "center" }]}>Autorize a leitura local de lançamentos, saldos, contas, cartões, faturas, categorias e limite mensal.</Text>
            <LedgerButton title="Autorizar leitura para relatórios" icon="shield-checkmark-outline" outline busy={busy}
              onPress={() => void setPermissions(permissions.mode === "assisted" ? "assisted" : "read", [...permissions.grants, ...reportGrants])} />
          </View>
        ) : answer?.missingAccess && <LedgerButton title="Gerenciar permissões no Assistente" outline onPress={openPermissions} />}
      </View>
      {answer && <AnalysisAnswer answer={answer} />}
    </>
  );
}
