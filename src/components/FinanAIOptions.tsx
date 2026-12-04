import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AI_PERMISSIONS, useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { FinanAIRemote } from "./FinanAIRemote";
import { LedgerButton, LedgerError, LedgerIconButton, useLedgerTheme } from "./ledger-ui";
import { confirmAction, Icon } from "./ui";

const modes = [
  { key: "disabled", title: "Só orientação", text: "Explicações financeiras sem acesso aos seus registros." },
  { key: "read", title: "Consulta", text: "Respostas com os dados que você autorizar." },
  { key: "assisted", title: "Assistido", text: "Consultas e propostas que esperam sua confirmação." },
] as const;

type Mode = (typeof modes)[number]["key"];

const formatActivity = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export function FinanAISettings() {
  const { c, d } = useLedgerTheme();
  const { state, ready, setPermissions, clearHistory } = useFinanAI();
  const { mode, grants } = state.permissions;
  const saving = useRef(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const scopes = AI_PERMISSIONS.filter((permission) => mode !== "disabled" && (permission.mode === "read" || mode === "assisted"));

  async function apply(nextMode: Mode, nextGrants: string[]) {
    if (saving.current) return;
    saving.current = true;
    setUpdating(true);
    setError("");
    try {
      await setPermissions(nextMode, nextGrants);
    } catch {
      setError("Não foi possível atualizar as permissões. Tente novamente.");
    } finally {
      saving.current = false;
      setUpdating(false);
    }
  }

  function changeMode(nextMode: Mode) {
    const available = AI_PERMISSIONS.filter((permission) =>
      nextMode !== "disabled" && (permission.mode === "read" || nextMode === "assisted"),
    );
    void apply(nextMode, grants.filter((id) => available.some((permission) => permission.id === id)));
  }

  return (
    <View style={styles.section}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={d.heading}>Permissões do Finan AI</Text>
        <Text style={d.muted}>Escolha o modo e selecione os acessos que deseja conceder. Você pode revogá-los aqui.</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Modo do assistente" style={styles.list}>
        {modes.map(({ key, title, text }) => (
          <Pressable key={key} accessibilityRole="radio" accessibilityLabel={title} accessibilityHint={text}
            accessibilityState={{ checked: mode === key, disabled: !ready || updating }}
            aria-checked={mode === key}
            disabled={!ready || updating} onPress={() => changeMode(key)}
            style={({ pressed }) => [d.row, styles.choice, {
              borderColor: mode === key ? c.green : c.line,
              backgroundColor: pressed || mode === key ? c.softGreen : c.surface,
            }]}>
            <Icon name={mode === key ? "radio-button-on" : "radio-button-off"} size={22} color={mode === key ? c.green : c.muted} />
            <View style={d.grow}>
              <Text style={[d.body, styles.strong]}>{title}</Text>
              <Text style={d.muted}>{text}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      {scopes.length > 0 && (
        <View style={styles.list}>
          <Text accessibilityRole="header" style={d.heading}>Acessos individuais</Text>
          {scopes.map(({ id, label }) => {
            const checked = grants.includes(id);
            return (
              <Pressable key={id} accessibilityRole="checkbox" accessibilityLabel={label}
                accessibilityState={{ checked, disabled: !ready || updating }}
                aria-checked={checked}
                disabled={!ready || updating} onPress={() => void apply(mode, checked ? grants.filter((grant) => grant !== id) : [...grants, id])}
                style={({ pressed }) => [d.row, styles.scope, { borderColor: c.line, backgroundColor: pressed ? c.inset : c.surface }]}>
                <Text style={[d.body, d.grow]}>{label}</Text>
                <Icon name={checked ? "checkbox-outline" : "square-outline"} size={22} color={checked ? c.green : c.muted} />
              </Pressable>
            );
          })}
        </View>
      )}
      <LedgerError text={error} />
      <FinanAIRemote />
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={d.heading}>Histórico das conversas</Text>
        <Text style={d.muted}>Evite guardar senhas, códigos de segurança ou dados completos de cartões em mensagens.</Text>
        <LedgerButton title="Limpar conversas" icon="trash-outline" outline disabled={!ready || state.conversations.length === 0}
          onPress={() => confirmAction("Limpar conversas?", "O histórico de mensagens será removido deste aparelho.", "Limpar",
            () => void clearHistory())} />
      </View>
    </View>
  );
}

export function FinanAIHistory({ onChat }: { onChat: () => void }) {
  const { c, d } = useLedgerTheme();
  const { state, ready, busy, selectConversation, newConversation, deleteConversation } = useFinanAI();
  const { data: { settings } } = useFinance();

  return (
    <View style={styles.section}>
      <View style={d.between}>
        <Text accessibilityRole="header" style={d.heading}>Conversas</Text>
        <LedgerButton title="Nova conversa" icon="add" disabled={!ready || busy}
          onPress={() => void newConversation().then(onChat)} />
      </View>
      {state.conversations.length === 0 && <Text style={d.muted}>As conversas iniciadas neste aparelho aparecem aqui.</Text>}
      <View style={styles.list}>
        {state.conversations.map((item, index) => {
          const active = item.id === state.activeId;
          const title = settings.hideAmounts ? `Conversa ${index + 1}` : item.title;
          return (
            <View key={item.id} style={[d.row, styles.historyRow, { backgroundColor: active ? c.softGreen : c.surface, borderColor: c.line }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={title || "Nova conversa"}
                accessibilityState={{ selected: active, disabled: busy }}
                disabled={busy} onPress={() => void selectConversation(item.id).then(onChat)}
                style={({ pressed }) => [d.row, d.grow, styles.historyButton, { opacity: pressed ? 0.7 : 1 }]}>
                <Icon name="chatbubble-ellipses-outline" color={c.green} size={20} />
                <Text numberOfLines={2} style={[d.body, d.grow]}>{title || "Nova conversa"}</Text>
              </Pressable>
              <LedgerIconButton label={`Apagar conversa ${index + 1}`} icon="trash-outline" disabled={busy}
                onPress={() => confirmAction("Apagar esta conversa?", "As mensagens desta conversa serão removidas deste aparelho.", "Apagar",
                  () => void deleteConversation(item.id))} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function FinanAIActivity() {
  const { c, d } = useLedgerTheme();
  const { state } = useFinanAI();

  return (
    <View style={styles.section}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={d.heading}>Atividade do Finan AI</Text>
        <Text style={d.muted}>Acompanhe propostas, confirmações e mudanças de permissão.</Text>
      </View>
      {state.activity.length === 0 && <Text style={d.muted}>Nenhuma atividade registrada.</Text>}
      <View style={styles.list}>
        {[...state.activity].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).map((event) => (
          <View key={event.id} style={[d.row, styles.choice, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Icon name="time-outline" size={20} color={c.green} />
            <View style={d.grow}>
              <Text style={d.body}>{event.label}</Text>
              <Text style={d.muted}>{formatActivity.format(new Date(event.time))}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 18 },
  intro: { gap: 6 },
  list: { gap: 8 },
  choice: { borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  scope: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  strong: { fontWeight: "600" },
  historyRow: { borderWidth: 1, borderRadius: 14, paddingLeft: 12, paddingRight: 6, gap: 5 },
  historyButton: { minHeight: 54, paddingVertical: 7, gap: 8 },
});
