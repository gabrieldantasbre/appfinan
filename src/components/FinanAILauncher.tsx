import { Pressable, StyleSheet, Text } from "react-native";
import { useTheme } from "../theme";
import { Icon } from "./ui";

export function FinanAILauncher({ onPress, resume = false }: { onPress: () => void; resume?: boolean }) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={resume ? "Retomar Finan AI" : "Abrir Finan AI"}
      onPress={onPress}
      style={({ pressed }) => [styles.button, {
        backgroundColor: c.navy, borderColor: c.green, opacity: pressed ? 0.8 : 1,
      }]}
    >
      <Icon name="sparkles" color={c.mint} size={19} />
      <Text style={[styles.label, { color: c.mint }]}>Finan AI</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8,
    flexDirection: "row", gap: 7, alignItems: "center", alignSelf: "flex-end", justifyContent: "center",
  },
  label: { fontSize: 13, fontWeight: "700" },
});
