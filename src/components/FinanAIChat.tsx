import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, View,
} from "react-native";
import { analysisShortcuts } from "../lib/finan-ai/analysis-shortcuts";
import { hasAiPermission, type AiMessage } from "../lib/finan-ai/types";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { FinanAIChatBubble, FinanAIComposer } from "./FinanAIChatParts";
import { FinanAIActivity, FinanAIHistory, FinanAISettings } from "./FinanAIOptions";
import { FinanAIProposalCard } from "./FinanAIProposalCard";
import { FinanAIReportExport } from "./FinanAIReportExport";
import { LedgerError, LedgerIconButton, useLedgerTheme } from "./ledger-ui";
import { LoadingBars } from "./Motion";
import { Icon, type IconName } from "./ui";

type Section = "chat" | "history" | "settings" | "activity";
type ChatProps = {
  panel?: boolean;
  initialSection?: Section;
  initialInput?: string;
  widened?: boolean;
  onBack?: () => void;
  onWiden?: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  onFullScreen?: () => void;
  onGuides: () => void;
  onReports: () => void;
  onSendDraft?: () => void;
};

const sections = [
  { id: "chat", title: "Chat" },
  { id: "history", title: "Conversas" },
  { id: "activity", title: "Atividade" },
  { id: "settings", title: "Ajustes" },
] as const satisfies readonly { id: Section; title: string }[];

const suggestions: readonly { label: string; text: string; icon: IconName; permission?: string }[] = [
  { label: "Livre hoje", text: "Quanto posso gastar hoje?", icon: "wallet-outline", permission: "balance" },
  { label: "Orçamentos", text: "Como estão meus orçamentos?", icon: "pie-chart-outline", permission: "budget" },
  { label: "Analisar meus gastos", text: "Analise meus gastos este mês", icon: "pie-chart-outline", permission: "transactions" },
  { label: "Consultar meu saldo", text: "Qual é meu saldo?", icon: "wallet-outline", permission: "balance" },
  { label: "Registrar uma despesa", text: "Registrar uma despesa", icon: "receipt-outline", permission: "create-transaction" },
  { label: "Registrar uma receita", text: "Registrar uma receita", icon: "add-circle-outline", permission: "create-transaction" },
  { label: "Criar uma meta", text: "Criar uma meta financeira", icon: "flag-outline", permission: "create-goal" },
  { label: "Planejar uma reserva", text: "Como montar uma reserva de emergência?", icon: "shield-checkmark-outline" },
  { label: "Comparar aplicações", text: "Como comparar aplicações?", icon: "trending-up-outline" },
];

const modeLabels = { disabled: "Só orientação", read: "Modo consulta", assisted: "Modo assistido" } as const;
const emptyMessages: readonly AiMessage[] = [];

export function FinanAIChat({ panel = false, initialSection = "chat", initialInput = "", widened = false,
  onBack, onWiden, onMinimize, onClose, onFullScreen, onGuides, onReports, onSendDraft }: ChatProps) {
  const { c, d } = useLedgerTheme();
  const { demo } = useFinance();
  const { ready, state, busy, error, send } = useFinanAI();
  const [section, setSection] = useState<Section>(initialSection);
  const [input, setInput] = useState(initialInput);
  const [showAnalyses, setShowAnalyses] = useState(false);
  const [sendError, setSendError] = useState("");
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const sending = useRef(false);
  const conversation = state.conversations.find((item) => item.id === state.activeId);
  const messages = conversation?.messages ?? emptyMessages;
  const mode = state.permissions.mode;
  const enabled = ready && !busy;

  useEffect(() => {
    if (section !== "chat" || messages.length === 0) return;
    const frame = requestAnimationFrame(() => list.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [conversation?.id, messages.length, section, busy]);

  async function submit(shortcut?: string) {
    const text = (shortcut ?? input).trim();
    if (!text || !enabled || sending.current) return;
    sending.current = true;
    setSendError("");
    if (shortcut === undefined) setInput("");
    try {
      await send(text);
      if (shortcut === undefined) onSendDraft?.();
    } catch {
      setSendError("Não foi possível enviar a mensagem. Tente novamente.");
      if (shortcut === undefined) setInput(text);
    } finally {
      sending.current = false;
    }
  }

  function backToChat() {
    setInput("");
    setSection("chat");
  }

  return (
    <KeyboardAvoidingView style={[styles.shell, { backgroundColor: c.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.header, { borderColor: c.line, backgroundColor: c.surface }]}>
        <View style={[styles.container, styles.headerTop]}>
          {onBack && <LedgerIconButton label="Voltar" icon="arrow-back" onPress={onBack} />}
          <View style={[d.row, d.grow, styles.identity]}>
            <View style={[styles.logo, { backgroundColor: c.softGreen }]}><Icon name="sparkles" size={21} color={c.green} /></View>
            <View style={d.grow}>
              <Text accessibilityRole="header" style={d.heading}>Finan AI</Text>
              <Text style={d.muted}>{demo ? "Demonstração" : modeLabels[mode]}</Text>
            </View>
          </View>
          {onWiden && <LedgerIconButton label={widened ? "Reduzir painel" : "Expandir painel"}
            icon={widened ? "contract-outline" : "expand-outline"} onPress={onWiden} />}
          {onFullScreen && <LedgerIconButton label="Abrir em tela cheia" icon="open-outline" onPress={onFullScreen} />}
          {onMinimize && <LedgerIconButton label="Minimizar painel" icon="remove-outline" onPress={onMinimize} />}
          {onClose && <LedgerIconButton label="Fechar painel" icon="close-outline" onPress={onClose} />}
        </View>
        <View accessibilityRole="tablist" accessibilityLabel="Seções do Finan AI" style={[styles.container, styles.toolbar]}>
          {sections.map(({ id, title }) => {
            const selected = section === id;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected}
                onPress={() => setSection(id)}
                style={({ pressed }) => [styles.topTab, { backgroundColor: selected || pressed ? c.softGreen : c.surface }]}>
                <Text style={[d.muted, styles.controlText, selected && { color: c.green }]}>{title}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir guias financeiros" onPress={onGuides}
            style={({ pressed }) => [styles.topTab, { backgroundColor: pressed ? c.softGreen : c.surface }]}>
            <Text style={[d.muted, styles.controlText]}>Guias</Text>
          </Pressable>
        </View>
      </View>

      {section === "chat" ? (
        <>
          <ScrollView ref={list} accessibilityLabel="Mensagens do Finan AI" style={styles.scroll}
            keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.container, styles.messages, !panel && styles.fullMessages]}>
            {ready && messages.length === 0 && (
              <View style={styles.welcome}>
                <View style={[styles.welcomeIcon, { backgroundColor: c.softGreen }]}>
                  <Icon name="sparkles-outline" size={27} color={c.green} />
                </View>
                <Text accessibilityRole="header" style={[d.title, styles.welcomeTitle]}>Como posso ajudar você hoje?</Text>
                <Text style={d.body}>{hasAiPermission(state.permissions,"transactions")
                  ? "Experimente perguntar “Pra onde foi meu dinheiro?” e depois “E no mês passado?”."
                  : "Podemos conversar sobre como organizar as contas. Para consultar seus números, escolha os acessos em Ajustes."}</Text>
                <View style={styles.suggestions}>
                  {suggestions.filter((item) => !item.permission || hasAiPermission(state.permissions, item.permission))
                    .map(({ label, text, icon }) => (
                      <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                        onPress={() => void submit(text)} disabled={!enabled}
                        style={({ pressed }) => [d.row, styles.suggestion,
                          { borderColor: c.line, backgroundColor: pressed ? c.softGreen : c.surface }]}>
                        <Icon name={icon} size={18} color={c.green} />
                        <Text style={[d.body, styles.suggestionText]}>{label}</Text>
                      </Pressable>
                    ))}
                </View>
                {mode === "disabled" && (
                  <Pressable accessibilityRole="button" onPress={() => setSection("settings")} style={styles.quickSettings}>
                    <Text style={[d.muted, { color: c.green }]}>Configurar acesso aos meus registros</Text>
                  </Pressable>
                )}
              </View>
            )}
            {messages.map((message) => (
              <FinanAIMessage key={message.id} message={message} onSettings={() => setSection("settings")}
                onChoice={(value) => void submit(value)} latest={message === messages.at(-1)} choicesEnabled={enabled} />
            ))}
            {(!ready || busy) && (
              <View style={d.row}>
                <LoadingBars color={c.green} />
                <Text accessibilityLiveRegion="polite" style={d.muted}>{ready ? "Processando…" : "Abrindo suas conversas…"}</Text>
              </View>
            )}
          </ScrollView>
          <FinanAIComposer input={input} onChange={setInput} onSend={() => void submit()} disabled={!enabled}>
            <LedgerError text={sendError || error} />
            <Pressable accessibilityRole="button" accessibilityLabel="Análises" accessibilityState={{ expanded: showAnalyses }}
              onPress={() => setShowAnalyses(!showAnalyses)} style={[d.row, styles.analysisToggle]}>
              <Icon name="bar-chart-outline" size={17} color={c.green} />
              <Text style={[d.body, styles.controlText]}>Análises</Text>
              <Icon name={showAnalyses ? "chevron-up" : "chevron-down"} size={16} color={c.muted} />
            </Pressable>
            {showAnalyses && (
              <View role="group" accessibilityLabel="Atalhos de análise" style={styles.suggestions}>
                {analysisShortcuts.map(({ id, title, question, icon }) => (
                  <Pressable key={id} accessibilityRole="button" accessibilityLabel={title} disabled={!enabled}
                    onPress={() => { setShowAnalyses(false); void submit(question); }}
                    style={({ pressed }) => [d.row, styles.suggestion, { borderColor: c.line,
                      backgroundColor: pressed ? c.softGreen : c.surface, opacity: enabled ? 1 : 0.6 }]}>
                    <Icon name={icon} size={17} color={c.green} />
                    <Text style={[d.body, styles.suggestionText]}>{title}</Text>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" accessibilityLabel="Abrir Modo IA dos relatórios"
                  onPress={() => { setShowAnalyses(false); onReports(); }}
                  style={[d.row, styles.suggestion, { borderColor: c.line, backgroundColor: c.softGreen }]}>
                  <Text style={[d.body, styles.suggestionText]}>Abrir Modo IA dos relatórios</Text>
                  <Icon name="arrow-forward-outline" size={16} color={c.green} />
                </Pressable>
              </View>
            )}
          </FinanAIComposer>
        </>
      ) : (
        <ScrollView key={section} style={styles.scroll} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.container, styles.messages]}>
          <LedgerError text={error} />
          {section === "history" && <FinanAIHistory onChat={backToChat} />}
          {section === "activity" && <FinanAIActivity />}
          {section === "settings" && <FinanAISettings />}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

function FinanAIMessage({ message, onSettings, onChoice, choicesEnabled, latest }: {
  message: AiMessage; onSettings: () => void; onChoice: (value: string) => void; choicesEnabled: boolean; latest: boolean;
}) {
  const { c, d } = useLedgerTheme();
  const { money, data } = useFinance();
  const { state } = useFinanAI();
  const fromUser = message.role === "user";
  const proposal = message.proposalId ? state.proposals.find((item) => item.id === message.proposalId) : undefined;
  const allowed = (!message.permission || hasAiPermission(state.permissions, message.permission)) &&
    !message.required?.some(id => !hasAiPermission(state.permissions,id));
  const peak = Math.max(0,...message.card?.rows?.map(r => Math.abs(r.cents ?? 0)) ?? []);
  const summary = allowed && message.card?.summary;

  return (
    <View style={[styles.message, fromUser ? styles.userMessage : styles.assistantMessage]}>
      {!!message.text && <FinanAIChatBubble text={message.text} fromUser={fromUser} />}
      {summary && <FinanAIChatBubble text={summary.before + money(summary.cents) + summary.after} />}
      {message.card && allowed && (
        <View style={[styles.answerCard, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[d.body, styles.messageAuthor]}>
            {message.card.title}
          </Text>
          {!!message.card.text && <Text style={d.muted}>{message.card.text}</Text>}
          {message.card.rows?.map((row, index) => (
            <View key={`${row.label}-${index}`} style={[d.between, styles.answerRow, { borderColor: c.line }]}>
              <View style={styles.answerLabel}>
                <Text style={d.muted}>{row.label}</Text>
                {!data.settings.hideAmounts && peak > 0 && row.cents !== undefined && (message.card?.rows?.length ?? 0) > 1 &&
                  <View style={{ marginTop:4, height:4, borderRadius:2, backgroundColor:row.cents < 0 ? c.red : c.green,
                    width:`${Math.abs(row.cents) / peak * 100}%` }} />}
              </View>
              <Text style={[d.body, d.number]}>{row.cents === undefined ? row.value : money(row.cents)}</Text>
            </View>
          ))}
          {message.exportable && <FinanAIReportExport card={message.card} generatedAt={message.time} />}
        </View>
      )}
      {!allowed && (
        <Pressable accessibilityRole="button" onPress={onSettings} style={styles.quickSettings}>
          <Text style={[d.muted, { color: c.green }]}>Conferir permissões</Text>
        </Pressable>
      )}
      {latest && allowed && message.choices && message.choices.length > 0 && (
        <View style={styles.suggestions} accessibilityLabel="Opções de resposta">
          {message.choices.map(({ label, text }, index) => (
            <Pressable key={index} accessibilityRole="button" accessibilityLabel={label} disabled={!choicesEnabled}
              onPress={() => onChoice(text)}
              style={({ pressed }) => [styles.suggestion, d.row, { borderColor: c.line,
                backgroundColor: pressed ? c.softGreen : c.surface, opacity: choicesEnabled ? 1 : 0.6 }]}>
              <Text style={[d.body, styles.suggestionText]}>{label}</Text>
              <Icon name="arrow-forward-outline" size={16} color={c.green} />
            </Pressable>
          ))}
        </View>
      )}
      {proposal && <FinanAIProposalCard key={proposal.id} proposal={proposal} />}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  container: { width: "100%", maxWidth: 900, alignSelf: "center" },
  header: { borderBottomWidth: 1 },
  headerTop: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 7, flexDirection: "row", gap: 5, alignItems: "center" },
  identity: { gap: 8 },
  logo: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  toolbar: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 8, paddingBottom: 7, gap: 2, alignItems: "center" },
  topTab: { flexGrow: 1, minWidth: 48, minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 6, borderRadius: 10 },
  controlText: { fontWeight: "600" },
  messages: { padding: 14, gap: 14 },
  fullMessages: { paddingTop: 20 },
  welcome: { gap: 11, paddingTop: 8 },
  welcomeIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  welcomeTitle: { maxWidth: 430 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  suggestion: { minHeight: 46, paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderRadius: 12, gap: 7, maxWidth: "100%" },
  suggestionText: { fontSize: 14, flexShrink: 1 },
  quickSettings: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  message: { gap: 6 },
  userMessage: { alignSelf: "flex-end", width: "100%" },
  assistantMessage: { alignSelf: "flex-start", width: "100%", maxWidth: 620 },
  messageAuthor: { fontWeight: "700" },
  answerCard: { borderWidth: 1, borderRadius: 15, padding: 13, gap: 7 },
  answerRow: { borderTopWidth: 1, paddingTop: 6, gap: 4 },
  answerLabel: { flexShrink: 1 },
  analysisToggle: { alignSelf: "flex-start", minHeight: 44, gap: 7, paddingHorizontal: 4 },
});
