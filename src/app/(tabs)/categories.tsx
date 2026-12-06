import { router } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { LedgerError, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { PageHeading } from "../../components/PageHeading";
import { CategoryBadge, Icon, type IconName } from "../../components/ui";
import { categoryIcons, categoryLabel, isCategoryArchived, type Category, type CategoryType } from "../../lib/categories";
import { useFinance } from "../../state/FinanceProvider";

const tabs = [
  { type: "expense", label: "Despesas" },
  { type: "income", label: "Receitas" },
] as const;

export default function CategoriesScreen() {
  const { c, d } = useLedgerTheme();
  const { width } = useWindowDimensions();
  const { data, setCategoryArchived } = useFinance();
  const [type, setType] = useState<CategoryType>("expense");
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const catalog = data.categories;
  const categories = catalog.filter((category) => category.type === type);
  const active = categories.filter((category) => !isCategoryArchived(category, catalog));
  const roots = active.filter((category) => !category.parentId);
  const archived = categories.filter((category) => category.archived &&
    (!category.parentId || roots.some((parent) => parent.id === category.parentId)));
  const compact = width < 560;
  const createLabel = type === "expense" ? "Categoria de despesa" : "Categoria de receita";

  async function toggleArchive(category: Category) {
    setBusy(true);
    setError("");
    try {
      await setCategoryArchived(category.id, !category.archived);
    } catch {
      setError("Não foi possível atualizar a categoria. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  function row(category: Category) {
    return (
      <CategoryRow
        key={category.id}
        category={category}
        label={category.archived ? categoryLabel(category, catalog) : category.label}
        compact={compact}
        busy={busy}
        onArchive={() => void toggleArchive(category)}
      />
    );
  }

  return (
    <LedgerScreen>
      <PageHeading title="Categorias" subtitle="Organize receitas e despesas por tipo." actions={
          <Pressable accessibilityRole="button" accessibilityLabel={createLabel}
            onPress={() => router.push({ pathname: "/category", params: { type } })}
            style={({ pressed }) => [d.row, styles.create, { backgroundColor: c.softGreen, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="add-circle-outline" color={c.green} size={20} />
            <Text style={[d.body, { color: c.green, fontWeight: "600" }]}>
              {createLabel}
            </Text>
          </Pressable>
      } />
      <View style={[d.panel, { padding: compact ? 14 : 22 }]}>
        <View>
          <View accessibilityRole="tablist" style={styles.tabs}>
            {tabs.map((tab) => (
              <Pressable key={tab.type} accessibilityRole="tab" accessibilityState={{ selected: type === tab.type }}
                onPress={() => { setType(tab.type); setArchivedOpen(false); }}
                style={[styles.tab, { borderBottomColor: type === tab.type ? c.green : c.line }]}>
                <Text style={[d.body, { color: type === tab.type ? c.green : c.muted, fontWeight: "600" }]}>
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {roots.map((category) => (
            <Fragment key={category.id}>
              {row(category)}
              {active.filter((item) => item.parentId === category.id).map(row)}
            </Fragment>
          ))}
          {roots.length === 0 && <Text style={[d.muted, styles.empty]}>Nenhuma categoria ativa.</Text>}
          {archived.length > 0 && (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={`Arquivadas (${archived.length})`}
                accessibilityState={{ expanded: archivedOpen }}
                onPress={() => setArchivedOpen(!archivedOpen)} style={[d.row, styles.archiveHeader]}>
                <Icon name={archivedOpen ? "chevron-down" : "chevron-forward"} color={c.muted} size={18} />
                <Text style={d.body}>Arquivadas ({archived.length})</Text>
              </Pressable>
              {archivedOpen && archived.map(row)}
            </>
          )}
        </View>
        <LedgerError text={error} />
      </View>
    </LedgerScreen>
  );
}

function CategoryRow({ category, label, compact, busy, onArchive }: {
  category: Category; label: string; compact: boolean; busy: boolean; onArchive: () => void;
}) {
  const { c, d } = useLedgerTheme();
  const nested = Boolean(category.parentId && !category.archived);
  const archiveLabel = category.archived ? "Restaurar" : "Arquivar";

  return (
    <View style={[d.row, styles.row, { borderBottomColor: c.line, paddingLeft: nested ? 18 : 0 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${label}`}
        onPress={() => router.push({ pathname: "/category", params: { id: category.id } })}
        style={({ pressed }) => [d.row, d.grow, styles.rowName, { opacity: pressed ? 0.65 : 1 }]}>
        <CategoryBadge icon={category.icon} color={categoryIcons[category.icon].color} size={nested ? 32 : 40} />
        <Text style={[d.body, d.grow, { fontWeight: nested ? "400" : "600" }]}>{label}</Text>
      </Pressable>
      <CategoryAction label={archiveLabel} description={`${archiveLabel} ${label}`} compact={compact} disabled={busy}
        icon={category.archived ? "arrow-undo-outline" : "archive-outline"} onPress={onArchive} />
      {!category.parentId && !category.archived && (
        <CategoryAction label="Subcategoria" description={`Adicionar subcategoria em ${label}`} compact={compact}
          icon="add" onPress={() => router.push({ pathname: "/category", params: { parentId: category.id } })} />
      )}
    </View>
  );
}

function CategoryAction({ label, description, icon, compact, disabled, onPress }: {
  label: string; description: string; icon: IconName; compact: boolean; disabled?: boolean; onPress: () => void;
}) {
  const { c, d } = useLedgerTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={description} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, { opacity: pressed || disabled ? 0.6 : 1 }]}>
      <Icon name={icon} color={c.blue} size={19} />
      {!compact && <Text style={[d.label, { color: c.blue }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  create: { justifyContent: "center", minHeight: 44, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, gap: 7 },
  tabs: { flexDirection: "row" },
  tab: { flex: 1, minHeight: 48, paddingVertical: 10, alignItems: "center", justifyContent: "center", borderBottomWidth: 2 },
  row: { minHeight: 62, gap: 2, borderBottomWidth: 1 },
  rowName: { minHeight: 62, paddingVertical: 8, gap: 9 },
  action: { minWidth: 44, minHeight: 44, flexDirection: "row", gap: 5, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  archiveHeader: { minHeight: 48, marginTop: 8, gap: 6 },
  empty: { paddingVertical: 18 },
});
