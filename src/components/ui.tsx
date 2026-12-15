import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import {
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ComponentProps, ReactNode } from "react";
import { getCategory } from "../lib/categories";
import { goalForecast } from "../lib/goals";
import { goalProgress } from "../lib/investments";
import {
  displayDate,
  monthLabel,
  occurrenceLabel,
  shiftMonth,
} from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import { layout, useTheme } from "../theme";
import { useNavigationLayout } from "./navigation-layout";
import { ActionPressable, LoadingBars } from "./Motion";
import { PageHeading } from "./PageHeading";
import type { Goal, Transaction } from "../types";

export type IconName = ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.ink} />;
}

export function CategoryBadge({ icon, color, size = 40, subtle = false }: {
  icon: IconName; color: string; size?: number; subtle?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: subtle ? colors.softGreen : color,
      alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} color={subtle ? colors.green : "#FFFFFF"} size={Math.round(size * 0.54)} />
    </View>
  );
}

export function Screen({ children, maxWidth }: { children: ReactNode; maxWidth?: number }) {
  const { colors, styles: s } = useTheme();
  const { demo, exitDemo, salaryError, refreshSalary } = useFinance();
  const { desktop } = useNavigationLayout();
  return (
    <SafeAreaView style={s.screen} edges={["top", "left", "right"]}>
      {demo && (
        <View
          style={{
            backgroundColor: colors.warningSurface,
            paddingHorizontal: 20,
            paddingVertical: 8,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ fontSize: 13, color: colors.warning, flex: 1 }}>
            Demonstração · dados fictícios
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void exitDemo()}
            style={{
              minHeight: 40,
              justifyContent: "center",
              paddingHorizontal: 12,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.warning }}>
              Sair
            </Text>
          </Pressable>
        </View>
      )}
      <ScrollView
        contentContainerStyle={[s.content, desktop && { paddingHorizontal: layout.desktopGutter, paddingTop: 28 },
          maxWidth !== undefined && { maxWidth }]}
        keyboardShouldPersistTaps="handled"
      >
        {salaryError && (
          <View style={s.card}>
            <ErrorMessage text="Não foi possível atualizar o salário automático. Seus registros foram mantidos." />
            <Button title="Tentar novamente" secondary onPress={() => void refreshSalary()} />
          </View>
        )}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function FormScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { colors, styles: s } = useTheme();
  const { demo } = useFinance();
  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom", "left", "right"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
        >
          <PageHeading title={title} subtitle={subtitle} actions={
            <Pressable style={s.iconButton} accessibilityRole="button" accessibilityLabel="Fechar"
              onPress={() => router.back()}>
              <Icon name="close" />
            </Pressable>
          } />
          {demo && (
            <Text style={[s.label, { color: colors.warning }]}>
              Você está editando apenas os dados de demonstração.
            </Text>
          )}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export type ButtonProps = {
  title: string;
  onPress: () => void;
  icon?: IconName;
  secondary?: boolean;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
};

export function Button({ title, onPress, icon, secondary, destructive, busy, disabled }: ButtonProps) {
  const { colors, styles: s } = useTheme();
  const inactive = Boolean(busy || disabled);
  const foreground = destructive ? colors.red : secondary ? colors.green : colors.onPrimary;
  return (
    <ActionPressable accessibilityLabel={title} aria-busy={busy}
      disabled={inactive} onPress={onPress}
      style={[s.button, secondary && s.secondaryButton,
        destructive && { backgroundColor: colors.redLight, borderColor: colors.redLight },
        disabled && !busy && { opacity: 0.5 }]}>
      <View style={[s.row, { gap: 8, flexShrink: 1, justifyContent: "center", opacity: busy && !icon ? 0 : 1 }]}>
        {icon && (busy ? <LoadingBars color={foreground} /> : <Icon name={icon} size={20} color={foreground} />)}
        <Text style={[s.buttonText, { color: foreground }]}>{title}</Text>
      </View>
      {busy && !icon && <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
        <LoadingBars color={foreground} />
      </View>}
    </ActionPressable>
  );
}

export function Field({
  label,
  hint,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const { colors, styles: s, dark } = useTheme();
  const { data } = useFinance();
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        secureTextEntry={data.settings.hideAmounts && props.keyboardType === "decimal-pad"}
        placeholderTextColor={colors.muted}
        keyboardAppearance={dark ? "dark" : "light"}
        selectionColor={colors.green}
        {...props}
        style={[s.input, props.style]}
      />
      {hint && <Text style={s.label}>{hint}</Text>}
    </View>
  );
}

export function ErrorMessage({ text }: { text: string }) {
  const { styles: s } = useTheme();
  return text ? (
    <View style={s.error} accessibilityRole="alert">
      <Text style={s.errorText}>{text}</Text>
    </View>
  ) : null;
}

export function SectionHeader({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  const { styles: s } = useTheme();
  return (
    <View style={s.between}>
      <Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={s.link}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function MonthPicker() {
  const { colors, styles: s } = useTheme();
  const { month, setMonth } = useFinance();
  return (
    <View
      style={[
        s.between,
        {
          backgroundColor: colors.surface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.line,
          paddingHorizontal: 4,
          gap: 0,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mês anterior"
        disabled={month === "1900-01"}
        onPress={() => setMonth(shiftMonth(month, -1))}
        style={[
          s.iconButton,
          { borderWidth: 0, backgroundColor: "transparent" },
        ]}
      >
        <Icon name="chevron-back" size={18} />
      </Pressable>
      <View style={[s.row, { gap: 7, flex: 1, justifyContent: "center" }]}>
        <Icon name="calendar-outline" size={16} color={colors.muted} />
        <Text
          style={[
            s.body,
            s.bold,
            { textTransform: "capitalize", fontSize: 14 },
          ]}
        >
          {monthLabel(month)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Próximo mês"
        disabled={month === "2100-12"}
        onPress={() => setMonth(shiftMonth(month, 1))}
        style={[
          s.iconButton,
          { borderWidth: 0, backgroundColor: "transparent" },
        ]}
      >
        <Icon name="chevron-forward" size={18} />
      </Pressable>
    </View>
  );
}

export function Progress({
  value,
  color,
  background,
}: {
  value: number;
  color?: string;
  background?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${Math.round(value * 100)} por cento`}
      style={{
        height: 8,
        borderRadius: 8,
        backgroundColor: background ?? colors.inset,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${Math.min(100, Math.max(0, value * 100))}%`,
          height: "100%",
          backgroundColor: color ?? colors.green,
          borderRadius: 8,
        }}
      />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  onPress,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: string;
  onPress?: () => void;
}) {
  const { colors, styles: s } = useTheme();
  return (
    <View
      style={[s.card, { alignItems: "center", paddingVertical: 28, gap: 12 }]}
    >
      <View
        style={{
          width: 58,
          height: 58,
          backgroundColor: colors.softGreen,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 20,
        }}
      >
        <Icon name={icon} size={27} color={colors.green} />
      </View>
      <Text accessibilityRole="header" style={[s.sectionTitle, { textAlign: "center" }]}>{title}</Text>
      <Text style={[s.subtitle, { textAlign: "center", maxWidth: 320 }]}>
        {description}
      </Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            justifyContent: "center",
          }}
        >
          <Text style={s.link}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function openTransactionRecord(item: Transaction) {
  if (item.source === "salary") router.push("/profile");
  else if (item.source === "investment") router.push({ pathname: "/investment-operation", params: { id: item.id.slice("investment:".length) } });
  else router.push({ pathname: "/transaction", params: { id: item.id } });
}

export function TransactionRow({ item }: { item: Transaction }) {
  const { colors, styles: s } = useTheme();
  const { data, money } = useFinance();
  const category = getCategory(item.category, data.categories);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.source === "salary" ? "Ajustar salário no perfil" : `Editar ${item.description}`}
      onPress={() => openTransactionRecord(item)}
      style={({ pressed }) => [
        s.row,
        { paddingVertical: 14, opacity: pressed ? 0.65 : 1 },
      ]}
    >
      <CategoryBadge icon={category.icon} color={category.color} size={40} subtle />
      <View style={[s.grow, { gap: 4 }]}>
        <Text numberOfLines={1} style={[s.body, s.bold]}>
          {item.description}
        </Text>
        <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>
          {category.label} · {item.invoiceDate ? "Fatura de " : item.paymentMethod === "credit" ? "Cartão · compra em " : ""}
          {displayDate(item.invoiceDate ?? item.date).slice(0, 5)}
          {item.source === "salary" ? " · automático" : ""}
          {item.occurrence ? ` · ${occurrenceLabel(item)}` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4, maxWidth: "48%" }}>
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[
            s.body,
            s.bold,
            s.number,
            { color: item.type === "income" ? colors.green : colors.ink },
          ]}
        >
            {item.type === "income" ? "+" : item.type === "transfer" ? "↔" : "−"} {money(item.amountCents)}
        </Text>
        {item.status === "pending" && (
          <Text style={{ fontSize: 12, color: colors.warning }}>
            {item.type === "income" ? "A receber" : item.type === "transfer" ? "A transferir" : "A pagar"}
          </Text>
        )}
        {item.paymentMethod === "credit" && item.status === "paid" && (
          <Text style={{ fontSize: 12, color: colors.green }}>Fatura paga</Text>
        )}
      </View>
    </Pressable>
  );
}

export function GoalCard({ goal }: { goal: Goal }) {
  const { colors, styles: s } = useTheme();
  const { data, money, portfolio, today } = useFinance();
  const { vault, savedCents } = goalProgress(data.investments, portfolio.vaultBalances, goal);
  const ratio = savedCents / goal.targetCents;
  const forecast = goalForecast(goal, savedCents, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Editar meta ${goal.name}`}
      onPress={() =>
        router.push({ pathname: "/goal", params: { id: goal.id } })
      }
      style={({ pressed }) => [s.card, { opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={s.between}>
        <View style={[s.row, { flex: 1 }]}>
          <View
            style={{
              padding: 10,
              borderRadius: 13,
              backgroundColor: colors.softGreen,
            }}
          >
            <Icon
              name={ratio >= 1 ? "checkmark-circle-outline" : goal.icon ?? "flag-outline"}
              color={colors[goal.color ?? "green"]}
            />
          </View>
          <Text style={[s.body, s.bold, s.grow]}>{goal.name}</Text>
        </View>
        {!data.settings.hideAmounts && <Text style={[s.link, s.number]}>{Math.floor(ratio * 100)}%</Text>}
      </View>
      {!data.settings.hideAmounts && <Progress value={ratio} color={colors[goal.color ?? "green"]} />}
      <Text style={s.label}>{goal.priority ?? "Média"} · {forecast.status} · faltam {money(forecast.remaining)}
        {forecast.months ? " · " + forecast.months + " meses" : ""}</Text>
      <View style={s.between}>
        <Text style={[s.body, s.bold, s.number]}>{money(savedCents)}</Text>
        <Text style={[s.label, s.number]}>de {money(goal.targetCents)}</Text>
      </View>
      {vault && <Text style={s.label}>Cofre · {vault.name}</Text>}
      {ratio >= 1 && (
        <Text style={[s.label, { color: colors.green }]}>
          Meta alcançada. Cada passo fez diferença!
        </Text>
      )}
    </Pressable>
  );
}

export function confirmAction(
  title: string,
  message: string,
  label: string,
  onConfirm: () => void,
) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancelar", style: "cancel" },
    { text: label, style: "destructive", onPress: onConfirm },
  ]);
}
