import { type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LedgerIconButton, useLedgerTheme } from "./ledger-ui";

export function AgendaSheet({ title, onClose, children, footer }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { c, d } = useLedgerTheme();
  const { width } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const wide = width >= 740;

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.overlay, { paddingTop: Math.max(top, 12), paddingLeft: left, paddingRight: right },
          wide && { justifyContent: "center", alignItems: "flex-end", paddingRight: right + 18, paddingBottom: bottom + 12 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar painel" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal role="dialog" accessibilityLabel={title}
          style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.line, paddingBottom: wide ? 0 : bottom },
            wide && { maxWidth: 450, borderRadius: 24 }]}>
          <View style={[d.row, styles.header, { borderColor: c.line }]}>
            <Text accessibilityRole="header" style={[d.heading, d.grow]}>{title}</Text>
            <LedgerIconButton label="Fechar" icon="close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}
            contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
          {footer && <View style={[styles.footer, { borderColor: c.line }]}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#00000099" },
  sheet: { width: "100%", maxHeight: "100%", borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  header: { paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 18, gap: 16 },
  footer: { padding: 14, borderTopWidth: 1, gap: 8 },
});
