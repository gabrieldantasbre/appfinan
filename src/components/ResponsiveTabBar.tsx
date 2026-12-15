import { type Tabs } from "expo-router";
import { useEffect, useState, type ComponentProps } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFinance } from "../state/FinanceProvider";
import { layout, useTheme } from "../theme";
import { BrandMark } from "./BrandMark";
import { ActionPressable, useMotionAllowed } from "./Motion";
import { sidebarWidth } from "./navigation-layout";
import { Icon, type IconName } from "./ui";

export const destinations = {
  index: { title: "Início", icon: "home-outline" },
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
  notifications: { title: "Alertas", icon: "notifications-outline" },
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
  { title: "Dia a dia", items: ["index", "overview", "transactions", "agenda", "notifications", "reports", "assistant"] },
  { title: "Patrimônio", items: ["accounts", "cards", "investments", "goals"] },
  { title: "Organização", items: ["categories", "records", "settings"] },
] as const satisfies readonly { title: string; items: readonly Destination[] }[];

const mobileShortcuts = [
  { name: "index", label: "Início" },
  { name: "transactions", label: "Extrato" },
  { name: "accounts", label: "Contas" },
  { name: "assistant", label: "Finan AI" },
] as const satisfies readonly { name: Destination; label: string }[];

const moreGroups = [
  { title: "Dia a dia", items: ["overview", "agenda", "notifications", "reports"] },
  { title: "Patrimônio", items: ["cards", "investments", "goals"] },
  { title: "Organização", items: ["categories", "records", "settings", "profile"] },
] as const satisfies readonly { title: string; items: readonly Destination[] }[];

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
  const { data, cardsOverview } = useFinance();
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
                onLongPress={() => longPress(name)} alert={name === "notifications" ? cardsOverview.alert : null} />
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
  const motion = useMotionAllowed();
  const { cardsOverview: { alert } } = useFinance();
  const [menuOpen, setMenuOpen] = useState(false);
  const moreActive = menuOpen || !mobileShortcuts.some((item) => item.name === active);
  const closeMenu = () => setMenuOpen(false);

  return (
    <View style={{ backgroundColor: colors.background, paddingLeft: insets.left + 10, paddingRight: insets.right + 10,
      paddingTop: 6, paddingBottom: Math.max(8, insets.bottom) }}>
      <View role="navigation" accessibilityLabel="Navegação principal"
        style={[styles.mobileBar, { borderColor: colors.line, backgroundColor: colors.surface }]}>
        <View accessibilityRole="tablist" accessibilityLabel="Atalhos"
          style={[styles.mobileTabs, { flex: mobileShortcuts.length }]}>
          {mobileShortcuts.map(({ name, label }) => (
            <ActionPressable key={name} accessibilityRole="tab" accessibilityLabel={name === "assistant" ? "Finan AI, assistente" : label}
              aria-selected={name === active}
              onPress={() => open(name)} onLongPress={() => longPress(name)}
              style={styles.mobileItem}>
              <ShortcutLabel icon={destinations[name].icon} label={label} selected={!menuOpen && name === active} />
            </ActionPressable>
          ))}
        </View>
        <ActionPressable accessibilityLabel={alert ? "Mais, com alerta de faturas" : "Mais"} aria-expanded={menuOpen}
          onPress={() => setMenuOpen(true)} style={styles.mobileItem}>
          <ShortcutLabel icon="grid-outline" label="Mais" selected={moreActive} alert={alert} />
        </ActionPressable>
      </View>
      {menuOpen && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent animationType={motion ? "fade" : "none"} onRequestClose={closeMenu}>
          <View style={[styles.scrim, { paddingTop: Math.max(insets.top, 12), paddingLeft: insets.left, paddingRight: insets.right }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={closeMenu} style={StyleSheet.absoluteFill} />
            <View role="dialog" accessibilityLabel="Mais opções" aria-modal
              style={[styles.moreSheet, { backgroundColor: colors.surface, borderColor: colors.line,
                paddingBottom: Math.max(insets.bottom, 12) }]}>
              <View style={[styles.moreHeader, { borderColor: colors.line }]}>
                <Text accessibilityRole="header" style={[styles.moreTitle, { color: colors.ink }]}>Mais opções</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={closeMenu}
                  style={({ pressed }) => [styles.close, { borderColor: colors.line, backgroundColor: pressed ? colors.inset : colors.surface }]}>
                  <Icon name="close" color={colors.muted} size={21} />
                </Pressable>
              </View>
              <ScrollView style={styles.moreScroll} contentContainerStyle={styles.moreList}>
                {moreGroups.map(group => (
                  <View key={group.title} style={styles.moreGroup}>
                    <Text accessibilityRole="header" style={[styles.groupLabel, { color: colors.muted }]}>{group.title}</Text>
                    <View style={styles.moreGrid}>
                      {group.items.map(name => (
                        <NavigationRow key={name} name={name} selected={active === name} inMenu
                          alert={name === "notifications" ? alert : null} onPress={() => {
                            closeMenu();
                            open(name);
                          }} />
                      ))}
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

type BillAlert = ReturnType<typeof useFinance>["cardsOverview"]["alert"];

function NavigationRow({ name, selected, onPress, onLongPress, inMenu = false, alert }: {
  name: Destination; selected: boolean; onPress: () => void; onLongPress?: () => void; inMenu?: boolean; alert: BillAlert;
}) {
  const { colors } = useTheme();
  const { title, icon } = destinations[name];
  const [hovered, setHovered] = useState(false);
  const rowColor = selected ? colors.onPrimary : colors.ink;

  return (
    <Pressable accessibilityRole={inMenu ? "button" : "tab"} aria-selected={inMenu ? undefined : selected}
      accessibilityState={inMenu ? { selected } : undefined}
      accessibilityLabel={alert ? `${title}, com alerta de faturas` : title} onPress={onPress} onLongPress={onLongPress}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.row, {
        backgroundColor: selected ? colors.primary : pressed || hovered ? colors.selected : inMenu ? colors.inset : "transparent",
      }, inMenu && styles.moreRow]}>
      <Icon name={icon} size={20} color={selected ? colors.onPrimary : inMenu ? colors.green : colors.muted} />
      <Text style={[styles.rowLabel, inMenu && styles.menuLabel, { color: rowColor, fontWeight: selected ? "700" : "500" }]}>
        {title}
      </Text>
      {alert && <View style={[styles.alertDot, { backgroundColor: alert === "critical" ? colors.red : colors.warning }]} />}
    </Pressable>
  );
}

function ShortcutLabel({ icon, label, selected, alert }: { icon: IconName; label: string; selected: boolean; alert?: BillAlert }) {
  const { colors } = useTheme();
  const motion = useMotionAllowed();
  const [focus] = useState(() => new Animated.Value(selected ? 1 : 0));
  useEffect(() => {
    const toValue = selected ? 1 : 0;
    if (!motion) return focus.setValue(toValue);
    const animation = Animated.timing(focus, {
      toValue, duration: 180, easing: Easing.out(Easing.cubic), isInteraction: false, useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [focus, motion, selected]);
  const color = selected ? colors.green : colors.muted;
  return (
    <>
      <Animated.View style={[styles.mobileIcon, selected && { backgroundColor: colors.primary }, {
        transform: [{ scale: focus.interpolate({ inputRange: [0, 1], outputRange: [0.91, 1] }) }],
      }]}>
        <Icon name={icon} size={23} color={selected ? colors.onPrimary : color} />
        {alert && <View style={[styles.alertDot, styles.mobileDot, { borderColor: colors.surface, backgroundColor: alert === "critical" ? colors.red : colors.warning }]} />}
      </Animated.View>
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
    letterSpacing: 1, textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, gap: 10 },
  rowLabel: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  sidebarFooter: { paddingHorizontal: 10, paddingTop: 12, borderTopWidth: 1 },
  profile: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7, paddingHorizontal: 8,
    minHeight: 52, borderWidth: 1, borderRadius: layout.controlRadius },
  profileIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  profileText: { flex: 1, minWidth: 0, gap: 1 },
  profileName: { fontSize: 13, lineHeight: 17, fontWeight: "700" },
  mobileBar: { width: "100%", maxWidth: 560, alignSelf: "center", flexDirection: "row", borderWidth: 1,
    borderRadius: 24, paddingHorizontal: 4, paddingVertical: 5, boxShadow: "0 3px 14px #102E2014" },
  mobileTabs: { flexDirection: "row" },
  mobileItem: { flex: 1, minWidth: 0, minHeight: 56, justifyContent: "center", alignItems: "center", gap: 3 },
  mobileIcon: { width: 48, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  alertDot: { width: 8, height: 8, borderRadius: 4 },
  mobileDot: { position: "absolute", top: 0, right: 3, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  mobileLabel: { fontSize: 12, lineHeight: 16, textAlign: "center", maxWidth: "100%" },
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "#00000094" },
  moreSheet: { width: "100%", maxWidth: 520, alignSelf: "center", maxHeight: "100%", borderWidth: 1,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  moreHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  moreTitle: { fontSize: 20, fontWeight: "700" },
  close: { width: 44, height: 44, borderWidth: 1, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  moreScroll: { flexGrow: 0, flexShrink: 1 },
  moreList: { padding: 14, gap: 20 },
  moreGroup: { gap: 5 },
  moreGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  moreRow: { minHeight: 52, flexBasis: "47%", flexGrow: 1, minWidth: 136, gap: 6, paddingHorizontal: 8 },
  menuLabel: { fontSize: 13 },
});
