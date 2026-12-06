import type { ReactNode } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { AI_LIMITS } from "../lib/finan-ai/types";
import { useFinance } from "../state/FinanceProvider";
import { layout, useTheme } from "../theme";
import { LedgerIconButton, useLedgerTheme } from "./ledger-ui";

export function FinanAIChatBubble({ text, fromUser = false }: { text: string; fromUser?: boolean }) {
  const { c, d } = useLedgerTheme();
  const { data } = useFinance();
  return (
    <View style={[styles.bubble, fromUser && styles.userBubble,
      { backgroundColor: fromUser ? c.softGreen : c.surface, borderColor: c.line }]}>
      <Text style={[d.muted, styles.author, { color: fromUser ? c.green : c.muted }]}>{fromUser ? "Você" : "Finan AI"}</Text>
      <Text accessibilityLiveRegion={fromUser ? "none" : "polite"} style={d.body}>
        {fromUser && data.settings.hideAmounts ? "Mensagem oculta pela preferência de privacidade." : text}
      </Text>
    </View>
  );
}

export function FinanAIComposer({ input, onChange, onSend, disabled = false, placeholder = "Escreva sua mensagem", children }: {
  input: string;
  onChange: (text: string) => void;
  onSend: () => void;
  disabled?: boolean;
  placeholder?: string;
  children?: ReactNode;
}) {
  const { c, d } = useLedgerTheme();
  const { dark } = useTheme();
  const { data } = useFinance();
  const canSend = !!input.trim() && !disabled;

  return (
    <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.inner}>
        {children}
        <View style={styles.row}>
          <TextInput accessibilityLabel="Mensagem para o Finan AI" value={input} onChangeText={onChange}
            placeholder={placeholder} placeholderTextColor={c.muted} selectionColor={c.green}
            maxLength={AI_LIMITS.input} returnKeyType="send" keyboardAppearance={dark ? "dark" : "light"}
            secureTextEntry={data.settings.hideAmounts} autoComplete="off"
            onSubmitEditing={() => { if (canSend) onSend(); }}
            style={[d.input, styles.input, { backgroundColor: c.inset }]} />
          <LedgerIconButton label="Enviar mensagem" icon="send" active onPress={onSend} disabled={!canSend} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { alignSelf: "flex-start", maxWidth: "100%", borderWidth: 1, borderRadius: 16, borderTopLeftRadius: 5,
    paddingHorizontal: 14, paddingVertical: 10, gap: 3 },
  userBubble: { alignSelf: "flex-end", maxWidth: "87%", borderTopLeftRadius: 16, borderTopRightRadius: 5 },
  author: { fontWeight: "700" },
  composer: { borderTopWidth: 1 },
  inner: { width: "100%", maxWidth: 900, alignSelf: "center", paddingHorizontal: layout.gutter, paddingTop: 8, paddingBottom: 10, gap: 4 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { minHeight: 46, flex: 1, minWidth: 0, paddingVertical: 8 },
});
