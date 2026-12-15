import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { ActionPressable } from "./Motion";
import { Icon } from "./ui";

const actions = [
  { label: "Despesa", icon: "arrow-up-outline", color: "red", tint: "redLight", href: "/transaction?type=expense" },
  { label: "Receita", icon: "arrow-down-outline", color: "green", tint: "selected", href: "/transaction?type=income" },
  { label: "Transferir", icon: "swap-horizontal", color: "blue", tint: "blueSurface", href: "/transaction?type=transfer" },
  { label: "Nova meta", icon: "flag-outline", color: "purple", tint: "purpleSurface", href: "/goal" },
  { label: "Posso comprar?", icon: "bag-handle-outline", color: "warning", tint: "warningSurface", href: "/purchase" },
  { label: "Planejar", icon: "options-outline", color: "green", tint: "softGreen", href: "/planning" },
] as const;

export function HomeActions() {
  const { colors } = useTheme();
  return (
    <View style={styles.grid}>
      {actions.map(({ label, icon, color, tint, href }) => (
        <ActionPressable key={label} accessibilityLabel={label} onPress={() => router.push(href)}
          style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={[styles.symbol, { backgroundColor: colors[tint] }]}>
            <Icon name={icon} color={colors[color]} size={23} />
          </View>
          <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
        </ActionPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 9, flexGrow: 1, alignContent: "stretch" },
  action: {
    flexBasis: "30%", flexGrow: 1, minWidth: 0, alignItems: "center", justifyContent: "center",
    paddingVertical: 12, paddingHorizontal: 3, gap: 8, borderWidth: 1, borderRadius: 18,
    boxShadow: "0 2px 4px #103E2706",
  },
  symbol: { width: 42, height: 42, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13, lineHeight: 17, fontWeight: "600", textAlign: "center" },
});
