import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LedgerButton, LedgerError, LedgerField, LedgerScreen, useLedgerTheme } from "../components/ledger-ui";
import { CategoryBadge } from "../components/ui";
import { categoryIcons, type CategoryIcon } from "../lib/categories";
import { useFinance } from "../state/FinanceProvider";

const icons = Object.keys(categoryIcons) as CategoryIcon[];

export default function CategoryForm() {
  const { c, d } = useLedgerTheme();
  const { id, parentId, type } = useLocalSearchParams<{ id?: string; parentId?: string; type?: string }>();
  const { data, saveCategory } = useFinance();
  const existing = data.categories.find((item) => item.id === id);
  const requestedParent = existing ? existing.parentId : parentId;
  const parent = data.categories.find((item) => item.id === requestedParent);
  const categoryType = existing?.type ?? parent?.type ?? (type === "income" ? "income" : "expense");
  const [label, setLabel] = useState(existing?.label ?? "");
  const [icon, setIcon] = useState<CategoryIcon>(existing?.icon ?? parent?.icon ?? "pricetag-outline");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const title = existing ? "Editar categoria" : parent ? "Nova subcategoria"
    : categoryType === "expense" ? "Nova categoria de despesa" : "Nova categoria de receita";

  async function save() {
    if (saving.current) return;
    if (!label.trim()) return setError("Informe o nome da categoria.");
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await saveCategory({ label, icon, type: categoryType, parentId: parent?.id }, id);
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a categoria.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <LedgerScreen form title={title} subtitle={parent?.label}>
      {(id && !existing) || (requestedParent && (!parent || parent.parentId || (!existing && parent.archived))) ? (
        <LedgerError text="Categoria indisponível. Volte à lista e escolha uma categoria ativa." />
      ) : (
        <>
          <LedgerField label="Nome" placeholder={parent ? "Ex. Mercado" : "Ex. Viagens"}
            value={label} onChangeText={setLabel} maxLength={60} autoCapitalize="sentences" />
          <View style={styles.field}>
            <Text style={d.label}>Ícone</Text>
            <View style={styles.icons}>
              {icons.map((name) => (
                <Pressable key={name} accessibilityRole="radio" accessibilityLabel={categoryIcons[name].label}
                  accessibilityState={{ checked: icon === name }} onPress={() => setIcon(name)}
                  style={[styles.choice, { borderColor: icon === name ? c.green : c.line, backgroundColor: icon === name ? c.softGreen : c.surface }]}>
                  <CategoryBadge icon={name} color={categoryIcons[name].color} size={32} />
                </Pressable>
              ))}
            </View>
          </View>
          <LedgerError text={error} />
          <LedgerButton title="Salvar categoria" icon="checkmark" busy={busy} onPress={() => void save()} />
        </>
      )}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  icons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { width: 46, height: 46, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
