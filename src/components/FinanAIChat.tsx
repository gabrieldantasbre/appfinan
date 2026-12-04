import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from "react-native";
import { exportAiReport } from "../lib/finan-ai/report-export";
import { AI_LIMITS, hasAiPermission, type AiMessage } from "../lib/finan-ai/types";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import { FinanAIActivity, FinanAIHistory, FinanAISettings } from "./FinanAIOptions";
import { FinanAIProposalCard } from "./FinanAIProposalCard";
import { LedgerButton, LedgerError, LedgerIconButton, useLedgerTheme } from "./ledger-ui";
import { Icon, type IconName } from "./ui";

type Section = "chat" | "history" | "settings" | "activity";
type ChatProps = {
  panel?: boolean;
  initialSection?: Section;
  widened?: boolean;
  onBack?: () => void;
  onWiden?: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  onFullScreen?: () => void;
  onGuides: () => void;
};

const sections = [
  { id: "chat", title: "Chat" },
  { id: "history", title: "Conversas" },
  { id: "activity", title: "Atividade" },
  { id: "settings", title: "Ajustes" },
] as const satisfies readonly { id: Section; title: string }[];

const suggestions: readonly { label: string; text: string; icon: IconName; permission?: string }[] = [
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

export function FinanAIChat({ panel = false, initialSection = "chat", widened = false, onBack, onWiden, onMinimize, onClose, onFullScreen, onGuides }: ChatProps) {
  const { c, d } = useLedgerTheme();
  const { dark } = useTheme();
  const { data, demo } = useFinance();
  const { ready, state, busy, error, send } = useFinanAI();
  const [section, setSection] = useState<Section>(initialSection);
  const [input, setInput] = useState("");
  const [sendError, setSendError] = useState("");
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const sending = useRef(false);
  const conversation = state.conversations.find((item) => item.id === state.activeId);
  const messages = conversation?.messages ?? emptyMessages;
  const mode = state.permissions.mode;
  const hideAmounts = data.settings.hideAmounts;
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
            <View style={[styles.logo, { backgroundColor: c.navy }]}><Icon name="sparkles" size={21} color={c.mint} /></View>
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
                <Text style={d.body}>Faça uma pergunta sobre finanças ou comece com uma sugestão.</Text>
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
                onChoice={(value) => void submit(value)} choicesEnabled={enabled} />
            ))}
            {(!ready || busy) && (
              <View style={d.row}>
                <ActivityIndicator size="small" color={c.green} />
                <Text accessibilityLiveRegion="polite" style={d.muted}>{ready ? "Processando…" : "Abrindo suas conversas…"}</Text>
              </View>
            )}
          </ScrollView>
          <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.line }]}>
            <View style={[styles.container, styles.composerInner]}>
              <LedgerError text={sendError || error} />
              <View style={styles.composeRow}>
                <TextInput
                  accessibilityLabel="Mensagem para o Finan AI"
                  value={input}
                  onChangeText={setInput}
                  placeholder="Escreva sua mensagem"
                  placeholderTextColor={c.muted}
                  selectionColor={c.green}
                  maxLength={AI_LIMITS.input}
                  returnKeyType="send"
                  keyboardAppearance={dark ? "dark" : "light"}
                  secureTextEntry={hideAmounts}
                  autoComplete="off"
                  onSubmitEditing={() => void submit()}
                  style={[d.input, styles.composeInput, { backgroundColor: c.inset }]}
                />
                <LedgerIconButton label="Enviar mensagem" icon="send" active onPress={() => void submit()}
                  disabled={!input.trim() || !enabled} />
              </View>
            </View>
          </View>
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

function FinanAIMessage({ message, onSettings, onChoice, choicesEnabled }: {
  message: AiMessage; onSettings: () => void; onChoice: (value: string) => void; choicesEnabled: boolean;
}) {
  const { c, d } = useLedgerTheme();
  const { data, money } = useFinance();
  const { state } = useFinanAI();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const fromUser = message.role === "user";
  const proposal = message.proposalId ? state.proposals.find((item) => item.id === message.proposalId) : undefined;
  const allowed = !message.permission || hasAiPermission(state.permissions, message.permission);
  const hidden = fromUser && data.settings.hideAmounts;
  const text = hidden ? "Mensagem oculta pela preferência de privacidade." : message.text;

  async function download() {
    if (!message.card || !message.exportable || !allowed || data.settings.hideAmounts || exporting) return;
    setExportError("");
    setExporting(true);
    try {
      await exportAiReport(message.card, message.time);
    } catch {
      setExportError("Não foi possível exportar o relatório. Tente novamente.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <View style={[styles.message, fromUser ? styles.userMessage : styles.assistantMessage]}>
      {!!text && (
        <View style={[styles.bubble, { backgroundColor: fromUser ? c.softGreen : c.surface, borderColor: c.line }]}>
          <Text style={[d.muted, styles.messageAuthor]}>{fromUser ? "Você" : "Finan AI"}</Text>
          <Text accessibilityLiveRegion={fromUser ? "none" : "polite"} style={d.body}>{text}</Text>
        </View>
      )}
      {message.card && allowed && (
        <View style={[styles.answerCard, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[d.body, styles.messageAuthor]}>
            {message.card.title}
          </Text>
          {!!message.card.text && <Text style={d.muted}>{message.card.text}</Text>}
          {message.card.rows?.map((row, index) => (
            <View key={`${row.label}-${index}`} style={[d.between, styles.answerRow, { borderColor: c.line }]}>
              <Text style={[d.muted, styles.answerLabel]}>{row.label}</Text>
              <Text style={[d.body, d.number]}>{row.cents === undefined ? row.value : money(row.cents)}</Text>
            </View>
          ))}
          {message.exportable && !data.settings.hideAmounts && (
            <LedgerButton title="Exportar relatório CSV" icon="download-outline" outline busy={exporting}
              onPress={() => void download()} />
          )}
          <LedgerError text={exportError} />
        </View>
      )}
      {!allowed && (
        <Pressable accessibilityRole="button" onPress={onSettings} style={styles.quickSettings}>
          <Text style={[d.muted, { color: c.green }]}>Conferir permissões</Text>
        </Pressable>
      )}
      {allowed && message.choices && message.choices.length > 0 && (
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
  userMessage: { alignSelf: "flex-end", maxWidth: "87%" },
  assistantMessage: { alignSelf: "flex-start", width: "100%", maxWidth: 620 },
  bubble: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 9, gap: 2, maxWidth: "100%" },
  messageAuthor: { fontWeight: "700" },
  answerCard: { borderWidth: 1, borderRadius: 15, padding: 13, gap: 7 },
  answerRow: { borderTopWidth: 1, paddingTop: 6, gap: 4 },
  answerLabel: { flexShrink: 1 },
  composer: { borderTopWidth: 1 },
  composerInner: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  composeRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  composeInput: { minHeight: 46, flex: 1, minWidth: 0, paddingVertical: 8 },
});
