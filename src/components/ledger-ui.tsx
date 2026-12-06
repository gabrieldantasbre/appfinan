import { router } from "expo-router";
import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getBank } from "../lib/accounts";
import { monthLabel, shiftMonth } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import { layout, themeColors, useTheme } from "../theme";
import type { BankAccount } from "../types";
import { Icon, type IconName } from "./ui";
import { PageHeading } from "./PageHeading";
import { useNavigationLayout } from "./navigation-layout";

function makeLedgerTheme(colors: typeof themeColors.light) {
  const c = { ...colors, text: colors.ink };
  const d = StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    content: { width: "100%", maxWidth: layout.pageWidth, alignSelf: "center", padding: layout.gutter, paddingTop: 20, paddingBottom: 36, gap: layout.gap },
    panel: { padding: 18, borderRadius: layout.panelRadius, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, gap: 16 },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    between: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 },
    grow: { flex: 1, minWidth: 0 },
    title: { fontSize: 30, lineHeight: 37, color: c.text, fontWeight: "700", letterSpacing: -0.9 },
    heading: { fontSize: 19, lineHeight: 26, color: c.text, fontWeight: "700", letterSpacing: -0.3 },
    body: { fontSize: 15, lineHeight: 22, color: c.text },
    muted: { fontSize: 13, lineHeight: 20, color: c.muted },
    label: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: c.muted },
    number: { fontVariant: ["tabular-nums"] },
    divider: { height: 1, backgroundColor: c.line },
    input: { borderWidth: 1, borderColor: c.inputLine, borderRadius: layout.controlRadius, minHeight: 50, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: c.text, backgroundColor: c.inset },
    chip: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: layout.controlRadius, borderWidth: 1, borderColor: c.line, justifyContent: "center", backgroundColor: c.surface },
    activeChip: { borderColor: c.green, backgroundColor: c.softGreen },
  });
  return { c, d };
}

const light = makeLedgerTheme(themeColors.light);
const dark = makeLedgerTheme(themeColors.dark);

export function useLedgerTheme() {
  return useTheme().dark ? dark : light;
}

export function LedgerScreen({ children, form = false, title, subtitle, onClose, maxWidth, gap = layout.gap, scrollRef, contentRef }: {
  children: ReactNode; form?: boolean; title?: string; subtitle?: string; onClose?: () => void; maxWidth?: number; gap?: number;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>; contentRef?: Ref<ComponentRef<typeof View>>;
}) {
  const { c, d } = useLedgerTheme();
  const { demo, salaryError, refreshSalary } = useFinance();
  const { desktop } = useNavigationLayout();
  return (
    <SafeAreaView style={d.screen} edges={form ? ["top", "bottom", "left", "right"] : ["top", "left", "right"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={[d.content,
          desktop && { paddingHorizontal: layout.desktopGutter, paddingTop: 28 },
          form && { maxWidth: layout.formWidth }, maxWidth !== undefined && { maxWidth }]}>
          {demo && <Text style={[d.muted, { color: c.warning, backgroundColor: c.warningSurface, padding: 10,
            borderRadius: layout.controlRadius }]}>Demonstração · dados fictícios</Text>}
          {salaryError && <LedgerButton title="Tentar atualizar salário novamente" onPress={() => void refreshSalary()} />}
          <View ref={contentRef} collapsable={contentRef ? false : undefined} style={form ? d.panel : { gap }}>
            {title && (
              <PageHeading title={title} subtitle={subtitle} actions={form
                ? <LedgerIconButton label="Fechar" icon="close" onPress={onClose ?? (() => router.back())} /> : undefined} />
            )}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function LedgerField({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const { c, d } = useLedgerTheme();
  const { dark } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={d.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} selectionColor={c.green}
        keyboardAppearance={dark ? "dark" : "light"}
        {...props} style={[d.input, props.style]} />
      {hint && <Text style={d.muted}>{hint}</Text>}
    </View>
  );
}

export function LedgerButton({ title, onPress, icon, outline = false, disabled = false, busy = false }: {
  title: string; onPress: () => void; icon?: IconName; outline?: boolean; disabled?: boolean; busy?: boolean;
}) {
  const { c, d } = useLedgerTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 48, borderRadius: layout.controlRadius, paddingHorizontal: 14, paddingVertical: 10,
        borderWidth: 1, borderColor: outline ? c.inputLine : "transparent", backgroundColor: outline ? c.surface : c.primary,
        alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8,
        opacity: disabled || busy ? 0.4 : pressed ? 0.7 : 1 }]}>
      {busy ? <ActivityIndicator color={outline ? c.green : c.onPrimary} /> : icon && <Icon name={icon} size={19} color={outline ? c.green : c.onPrimary} />}
      <Text style={[d.body, { fontWeight: "600", color: outline ? c.green : c.onPrimary, textAlign: "center" }]}>{title}</Text>
    </Pressable>
  );
}

export function LedgerIconButton({ label, icon, onPress, active = false, disabled = false, busy = false, large = false }: {
  label: string; icon: IconName; onPress: () => void; active?: boolean; disabled?: boolean; busy?: boolean; large?: boolean;
}) {
  const { c } = useLedgerTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => ({ width: large ? 66 : 44, height: large ? 66 : 44, borderRadius: layout.controlRadius,
        borderWidth: active ? 0 : 1, borderColor: c.line, backgroundColor: active ? c.primary : c.surface,
        alignItems: "center", justifyContent: "center", opacity: disabled || busy ? 0.4 : pressed ? 0.6 : 1 })}>
      {busy ? <ActivityIndicator color={active ? c.onPrimary : c.text} /> : <Icon name={icon} size={large ? 35 : 21} color={active ? c.onPrimary : c.muted} />}
    </Pressable>
  );
}

export function LedgerError({ text }: { text: string }) {
  const { c, d } = useLedgerTheme();
  return text ? <View accessibilityRole="alert" style={{ padding: 12, borderRadius: 12, backgroundColor: c.redLight }}><Text style={[d.body, { color: c.red }]}>{text}</Text></View> : null;
}

const accountIconNames: Record<BankAccount["icon"], IconName> = {
  bank: "business-outline", wallet: "wallet-outline", cash: "cash-outline",
  card: "card-outline", business: "business-outline", briefcase: "briefcase-outline",
};
export function BankBadge({ bankId, icon = "bank", size = 36 }: { bankId: string; icon?: BankAccount["icon"]; size?: number }) {
  const bank = getBank(bankId);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bank.color,
      alignItems: "center", justifyContent: "center" }}>
      {icon === "bank" ? <Text style={{ fontSize: size * 0.37, color: "#FFFFFF", fontWeight: "800", letterSpacing: -1 }}>{bank.mark}</Text>
        : <Icon name={accountIconNames[icon]} color="#FFFFFF" size={size * 0.5} />}
    </View>
  );
}

export interface LedgerOption { value: string; label: string; detail?: string; leading?: ReactNode }
export function LedgerSelect({ label, value, options, onChange, placeholder = "Selecionar", compact = false }: {
  label: string; value: string; options: LedgerOption[]; onChange: (value: string) => void; placeholder?: string; compact?: boolean;
}) {
  const { c, d } = useLedgerTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <View style={{ gap: 8 }}>
      {!compact && <Text style={d.label}>{label}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={[d.input, d.row, { paddingVertical: 9 }, compact && { borderRadius: 30, backgroundColor: c.inset, borderColor: "transparent" }]}>
        {selected?.leading}
        <Text numberOfLines={1} style={[d.body, d.grow]}>{compact && value === "all" ? label : selected?.label ?? placeholder}</Text>
        <Icon name="chevron-down" color={c.muted} size={15} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "#000000B8", justifyContent: "center", padding: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar seleção" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
          <View accessibilityViewIsModal style={[d.panel, { maxHeight: "80%", width: "100%", maxWidth: 540, alignSelf: "center" }]}>
            <View style={d.between}><Text style={d.heading}>{label}</Text><LedgerIconButton label="Fechar opções" icon="close" onPress={() => setOpen(false)} /></View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {options.map((option) => (
                <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.label}
                  accessibilityState={{ selected: option.value === value }}
                  onPress={() => { onChange(option.value); setOpen(false); }}
                  style={[d.row, { minHeight: 58, padding: 10, borderRadius: 12, backgroundColor: option.value === value ? c.softGreen : "transparent" }]}>
                  {option.leading}<View style={d.grow}><Text style={d.body}>{option.label}</Text>{option.detail && <Text style={d.muted}>{option.detail}</Text>}</View>
                  {option.value === value && <Icon name="checkmark" color={c.green} size={21} />}
                </Pressable>
              ))}
              {options.length === 0 && <Text style={d.muted}>Nenhuma opção disponível.</Text>}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function LedgerMonthPicker() {
  const { c, d } = useLedgerTheme();
  const { month, setMonth } = useFinance();
  const label = monthLabel(month);
  return (
    <View style={[d.row, { justifyContent: "center", gap: 6, backgroundColor: c.surface,
      borderWidth: 1, borderColor: c.line, borderRadius: layout.controlRadius }]}>
      <LedgerIconButton label="Mês anterior" icon="chevron-back" disabled={month <= "1900-01"} onPress={() => setMonth(shiftMonth(month, -1))} />
      <Text numberOfLines={1} adjustsFontSizeToFit
        style={[d.body, d.grow, { textAlign: "center", fontSize: 14, fontWeight: "600" }]}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </Text>
      <LedgerIconButton label="Próximo mês" icon="chevron-forward" disabled={month >= "2100-12"} onPress={() => setMonth(shiftMonth(month, 1))} />
    </View>
  );
}
