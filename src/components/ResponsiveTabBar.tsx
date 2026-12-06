import { type Tabs } from "expo-router";
import { useState, type ComponentProps } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFinance } from "../state/FinanceProvider";
import { layout, useTheme } from "../theme";
import { BrandMark } from "./BrandMark";
import { sidebarWidth } from "./navigation-layout";
import { Icon, type IconName } from "./ui";

export const destinations = {
  index: { title: "Início", icon: "grid-outline" },
  overview: { title: "Visão geral", icon: "trending-up-outline" },
  reports: { title: "Relatórios", icon: "bar-chart-outline" },
  transactions: { title: "Lançamentos", icon: "receipt-outline" },
  assistant: { title: "Assistente", icon: "sparkles-outline" },
  agenda: { title: "Agenda", icon: "calendar-outline" },
  records: { title: "Registros", icon: "time-outline" },
  investments: { title: "Investimentos", icon: "stats-chart-outline" },
  accounts: { title: "Contas", icon: "wallet-outline" },
  cards: { title: "Cartões", icon: "card-outline" },
  categories: { title: "Categorias", icon: "pricetags-outline" },
  goals: { title: "Metas", icon: "flag-outline" },
  notifications: { title: "Notificações", icon: "notifications-outline" },
  settings: { title: "Configurações", icon: "settings-outline" },
  profile: { title: "Perfil", icon: "person-circle-outline" },
} as const satisfies Record<string, { title: string; icon: IconName }>;

type Destination = keyof typeof destinations;
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];
type NavigationProps = Pick<TabBarProps, "insets"> & {
  active: string;
  open: (name: Destination) => void;
  longPress: (name: Destination) => void;
};

const sidebarGroups = [
  { title: "Dia a dia", items: ["index", "overview", "transactions", "agenda", "reports", "assistant"] },
  { title: "Patrimônio", items: ["accounts", "cards", "investments", "goals"] },
  { title: "Organização", items: ["categories", "records", "notifications", "settings"] },
] as const satisfies readonly { title: string; items: readonly Destination[] }[];

const mobileShortcuts = [
  { name: "index", label: "Início" },
  { name: "overview", label: "Resumo" },
  { name: "transactions", label: "Extrato" },
  { name: "accounts", label: "Contas" },
  { name: "assistant", label: "Assistente" },
] as const satisfies readonly { name: Destination; label: string }[];

const moreDestinations = [
  "reports", "agenda", "notifications", "records", "investments", "cards", "categories", "goals", "settings", "profile",
] as const satisfies readonly Destination[];

export function ResponsiveTabBar({ desktop, state, emitter, navigateToTab, insets }: TabBarProps & { desktop: boolean }) {
  const active = state.routes[state.index].name;
  const getRoute = (name: Destination) => state.routes.find((route) => route.name === name);
  const open = (name: Destination) => {
    const route = getRoute(name);
    if (!route) return;
    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (active !== name && !event.defaultPrevented) navigateToTab(route.key);
  };
  const longPress = (name: Destination) => {
    const route = getRoute(name);
    if (route) emitter.emit({ type: "tabLongPress", target: route.key });
  };

  return desktop
    ? <DesktopNavigation active={active} insets={insets} open={open} longPress={longPress} />
    : <MobileNavigation active={active} insets={insets} open={open} longPress={longPress} />;
}

function DesktopNavigation({ active, open, longPress, insets }: NavigationProps) {
  const { data } = useFinance();
  const { colors } = useTheme();
  const profileName = data.settings.name.trim();
  const profileActive = active === "profile";

  return (
    <View role="navigation" accessibilityLabel="Navegação principal" style={[styles.sidebar, {
      width: sidebarWidth + insets.left,
      paddingLeft: insets.left,
      paddingTop: insets.top,
      backgroundColor: colors.surface,
      borderColor: colors.line,
    }]}>
      <View style={styles.brand}>
        <BrandMark size={34} />
        <Text style={[styles.brandText, { color: colors.ink }]}>Finan</Text>
      </View>
      <ScrollView accessibilityRole="tablist" accessibilityLabel="Seções"
        style={styles.sidebarScroll} contentContainerStyle={styles.sidebarList}>
        {sidebarGroups.map((group) => (
          <View key={group.title} style={styles.sidebarGroup}>
            <Text style={[styles.groupLabel, { color: colors.muted }]}>{group.title}</Text>
            {group.items.map((name) => (
              <NavigationRow key={name} name={name} selected={active === name} onPress={() => open(name)}
                onLongPress={() => longPress(name)} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.sidebarFooter, { borderColor: colors.line, paddingBottom: Math.max(12, insets.bottom) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={profileName ? `Perfil de ${profileName}` : "Seu perfil"}
          accessibilityState={{ selected: profileActive }} onPress={() => open("profile")} onLongPress={() => longPress("profile")}
          style={({ pressed }) => [styles.profile, { borderColor: profileActive ? colors.green : colors.line,
            backgroundColor: profileActive || pressed ? colors.softGreen : colors.surface }]}>
          <View style={[styles.profileIcon, { borderColor: colors.line, backgroundColor: colors.softGreen }]}>
            <Icon name="person" size={19} color={profileActive ? colors.green : colors.muted} />
          </View>
          <View style={styles.profileText}>
            <Text numberOfLines={1} style={[styles.profileName, { color: colors.ink }]}>{profileName || "Seu perfil"}</Text>
          </View>
          <Icon name="chevron-forward" size={14} color={profileActive ? colors.green : colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

function MobileNavigation({ active, open, longPress, insets }: NavigationProps) {
  const { colors } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const moreActive = menuOpen || !mobileShortcuts.some((item) => item.name === active);
  const closeMenu = () => setMenuOpen(false);

  return (
    <View style={{ backgroundColor: colors.background, paddingLeft: insets.left + 8, paddingRight: insets.right + 8,
      paddingTop: 4, paddingBottom: Math.max(6, insets.bottom + 4) }}>
      <View role="navigation" accessibilityLabel="Navegação principal"
        style={[styles.mobileBar, { borderColor: colors.line, backgroundColor: colors.surface }]}>
        <View accessibilityRole="tablist" accessibilityLabel="Atalhos"
          style={[styles.mobileTabs, { flex: mobileShortcuts.length }]}>
          {mobileShortcuts.map(({ name, label }) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityLabel={label} aria-selected={name === active}
              onPress={() => open(name)} onLongPress={() => longPress(name)}
              style={({ pressed }) => [styles.mobileItem, name === "assistant" && styles.assistantShortcut,
                { opacity: pressed ? 0.7 : 1 }]}>
              <ShortcutLabel icon={destinations[name].icon} label={label} selected={name === active} />
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Mais" aria-expanded={menuOpen}
          onPress={() => setMenuOpen(true)} style={({ pressed }) => [styles.mobileItem, { opacity: pressed ? 0.7 : 1 }]}>
          <ShortcutLabel icon="ellipsis-horizontal" label="Mais" selected={moreActive} />
        </Pressable>
      </View>
      {menuOpen && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={closeMenu}>
          <View style={[styles.scrim, { paddingTop: Math.max(insets.top, 12), paddingLeft: insets.left, paddingRight: insets.right }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={closeMenu} style={StyleSheet.absoluteFill} />
            <View role="dialog" accessibilityLabel="Mais opções" aria-modal
              style={[styles.moreSheet, { backgroundColor: colors.surface, borderColor: colors.line,
                paddingBottom: Math.max(insets.bottom, 12) }]}>
              <View style={[styles.moreHeader, { borderColor: colors.line }]}>
                <Text accessibilityRole="header" style={[styles.moreTitle, { color: colors.ink }]}>Mais</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={closeMenu}
                  style={({ pressed }) => [styles.close, { borderColor: colors.line, backgroundColor: pressed ? colors.inset : colors.surface }]}>
                  <Icon name="close" color={colors.muted} size={21} />
                </Pressable>
              </View>
              <ScrollView style={styles.moreScroll} contentContainerStyle={styles.moreList}>
                {moreDestinations.map((name) => (
                  <NavigationRow key={name} name={name} selected={active === name} showArrow onPress={() => {
                    closeMenu();
                    open(name);
                  }} />
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

function NavigationRow({ name, selected, onPress, onLongPress, showArrow = false }: {
  name: Destination; selected: boolean; onPress: () => void; onLongPress?: () => void; showArrow?: boolean;
}) {
  const { colors } = useTheme();
  const { title, icon } = destinations[name];
  const [hovered, setHovered] = useState(false);
  const rowColor = selected ? colors.green : colors.ink;

  return (
    <Pressable accessibilityRole={showArrow ? "button" : "tab"} aria-selected={showArrow ? undefined : selected}
      accessibilityState={showArrow ? { selected } : undefined}
      accessibilityLabel={title} onPress={onPress} onLongPress={onLongPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.row, {
        backgroundColor: selected ? colors.softGreen : pressed || hovered ? colors.inset : "transparent",
      }, showArrow && styles.moreRow]}>
      <Icon name={icon} size={19} color={selected ? colors.green : colors.muted} />
      <Text style={[styles.rowLabel, { color: rowColor, fontWeight: selected ? "700" : "500" }]}>
        {title}
      </Text>
      {showArrow && <Icon name={selected ? "checkmark" : "chevron-forward"} size={16} color={selected ? colors.green : colors.muted} />}
    </Pressable>
  );
}

function ShortcutLabel({ icon, label, selected }: { icon: IconName; label: string; selected: boolean }) {
  const { colors } = useTheme();
  const color = selected ? colors.green : colors.muted;
  return (
    <>
      <View style={[styles.mobileIcon, selected && { backgroundColor: colors.softGreen }]}>
        <Icon name={icon} size={20} color={color} />
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}
        style={[styles.mobileLabel, { color, fontWeight: selected ? "700" : "500" }]}>{label}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  sidebar: { flexShrink: 0, alignSelf: "stretch", borderRightWidth: 1 },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 19, paddingTop: 24, paddingBottom: 23 },
  brandText: { fontSize: 24, letterSpacing: -0.8, fontWeight: "800" },
  sidebarScroll: { flexGrow: 1, flexShrink: 1 },
  sidebarList: { paddingHorizontal: 10, paddingBottom: 12, gap: 16 },
  sidebarGroup: { gap: 2 },
  groupLabel: { paddingLeft: 10, marginBottom: 3, fontSize: 11, lineHeight: 17, fontWeight: "700",
    letterSpacing: 0.15 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, gap: 10, borderWidth: 1, borderColor: "transparent" },
  rowLabel: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  sidebarFooter: { paddingHorizontal: 10, paddingTop: 12, borderTopWidth: 1 },
  profile: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7, paddingHorizontal: 8,
    minHeight: 52, borderWidth: 1, borderRadius: layout.controlRadius },
  profileIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  profileText: { flex: 1, minWidth: 0, gap: 1 },
  profileName: { fontSize: 13, lineHeight: 17, fontWeight: "700" },
  mobileBar: { width: "100%", maxWidth: 560, alignSelf: "center", flexDirection: "row", borderWidth: 1,
    borderRadius: 16, paddingHorizontal: 3, paddingVertical: 2 },
  mobileTabs: { flexDirection: "row" },
  mobileItem: { flex: 1, minWidth: 0, minHeight: 54, justifyContent: "center", alignItems: "center", gap: 3 },
  assistantShortcut: { flex: 1.2 },
  mobileIcon: { width: 43, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  mobileLabel: { fontSize: 11, lineHeight: 15, textAlign: "center" },
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "#00000094" },
  moreSheet: { width: "100%", maxWidth: 520, alignSelf: "center", maxHeight: "100%", borderWidth: 1,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  moreHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  moreTitle: { fontSize: 20, fontWeight: "700" },
  close: { width: 44, height: 44, borderWidth: 1, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  moreScroll: { flexGrow: 0, flexShrink: 1 },
  moreList: { paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  moreRow: { minHeight: 48 },
});
