import { router, type Tabs } from "expo-router";
import { useState, type ComponentProps } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import { BrandMark } from "./BrandMark";
import { FinanAILauncher } from "./FinanAILauncher";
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
  ["index", "overview", "transactions", "assistant", "reports", "agenda", "records"],
  ["investments", "accounts", "cards"],
  ["categories", "goals", "settings"],
] as const satisfies readonly (readonly Destination[])[];

const mobileShortcuts = [
  { name: "index", label: "Início" },
  { name: "overview", label: "Resumo" },
  { name: "transactions", label: "Extrato" },
  { name: "accounts", label: "Contas" },
  { name: "assistant", label: "Assistente" },
] as const satisfies readonly { name: Destination; label: string }[];

const moreDestinations = [
  "reports", "agenda", "records", "investments", "cards", "categories", "goals", "settings", "profile",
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
  const { colors } = useTheme();
  const { data } = useFinance();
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
          <View key={group[0]} style={styles.sidebarGroup}>
            {group.map((name) => (
              <NavigationRow key={name} name={name} selected={active === name} onPress={() => open(name)}
                onLongPress={() => longPress(name)} count={name === "accounts" ? data.accounts.length : 0} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.sidebarFooter, { borderColor: colors.line, paddingBottom: Math.max(12, insets.bottom) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={profileName ? `Perfil de ${profileName}` : "Seu perfil"}
          accessibilityState={{ selected: profileActive }} onPress={() => open("profile")} onLongPress={() => longPress("profile")}
          style={({ pressed }) => [styles.profile, { borderColor: profileActive ? colors.green : colors.line,
            backgroundColor: profileActive || pressed ? colors.softGreen : colors.background }]}>
          <View style={[styles.profileIcon, { borderColor: colors.line, backgroundColor: colors.inset }]}>
            <Icon name="person" size={19} color={profileActive ? colors.green : colors.muted} />
          </View>
          <View style={styles.profileText}>
            <Text numberOfLines={1} style={[styles.profileName, { color: colors.ink }]}>{profileName || "Seu perfil"}</Text>
            {profileName ? <Text style={[styles.profileCaption, { color: colors.muted }]}>Perfil</Text> : null}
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
      paddingBottom: Math.max(8, insets.bottom + 4) }}>
      {active !== "assistant" && (
        <View style={styles.mobileLauncher}>
          <FinanAILauncher onPress={() => router.navigate({ pathname: "/assistant", params: { view: "chat" } })} />
        </View>
      )}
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

function NavigationRow({ name, selected, onPress, onLongPress, count = 0, showArrow = false }: {
  name: Destination; selected: boolean; onPress: () => void; onLongPress?: () => void; count?: number; showArrow?: boolean;
}) {
  const { colors } = useTheme();
  const { title, icon } = destinations[name];
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable accessibilityRole={showArrow ? "button" : "tab"} aria-selected={showArrow ? undefined : selected}
      accessibilityState={showArrow ? { selected } : undefined}
      accessibilityLabel={count > 0 ? `${title}, ${count} cadastradas` : title} onPress={onPress} onLongPress={onLongPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.row, {
        backgroundColor: selected ? colors.softGreen : pressed || hovered ? colors.inset : "transparent",
      }, showArrow && styles.moreRow]}>
      <Icon name={icon} size={20} color={selected ? colors.green : colors.muted} />
      <Text style={[styles.rowLabel, { color: selected || showArrow ? colors.ink : colors.muted, fontWeight: selected ? "700" : "600" }]}>
        {title}
      </Text>
      {count > 0 && (
        <View style={[styles.badge, { borderColor: colors.inputLine }]}>
          <Text style={[styles.badgeText, { color: colors.muted }]}>{count}</Text>
        </View>
      )}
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
  brand: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 18, paddingVertical: 17 },
  brandText: { fontSize: 24, letterSpacing: -0.8, fontWeight: "800" },
  sidebarScroll: { flexGrow: 1, flexShrink: 1 },
  sidebarList: { paddingHorizontal: 10, paddingBottom: 12, gap: 16 },
  sidebarGroup: { gap: 2 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 12, gap: 11 },
  rowLabel: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  badge: { minWidth: 20, minHeight: 20, paddingHorizontal: 4, borderWidth: 1, borderRadius: 12,
    alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 11, fontWeight: "600", fontVariant: ["tabular-nums"] },
  sidebarFooter: { paddingHorizontal: 10, paddingTop: 12, borderTopWidth: 1 },
  profile: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7, paddingHorizontal: 8,
    minHeight: 56, borderWidth: 1, borderRadius: 30 },
  profileIcon: { width: 36, height: 36, borderWidth: 1, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  profileText: { flex: 1, minWidth: 0, gap: 1 },
  profileName: { fontSize: 13, lineHeight: 17, fontWeight: "700" },
  profileCaption: { fontSize: 11, lineHeight: 15 },
  mobileBar: { width: "100%", maxWidth: 560, alignSelf: "center", flexDirection: "row", borderWidth: 1,
    borderRadius: 18, paddingHorizontal: 4, paddingVertical: 5 },
  mobileLauncher: { width: "100%", maxWidth: 560, alignSelf: "center", paddingBottom: 8, paddingRight: 4 },
  mobileTabs: { flexDirection: "row" },
  mobileItem: { flex: 1, minWidth: 0, minHeight: 58, justifyContent: "center", alignItems: "center", gap: 4 },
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
