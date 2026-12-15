import { StyleSheet } from "react-native";
import { createContext, createElement, useContext, type ReactNode } from "react";
import type { ThemeMode } from "./types";

export const layout = {
  gutter: 16,
  desktopGutter: 32,
  pageWidth: 1224,
  formWidth: 640,
  gap: 18,
  controlRadius: 12,
  panelRadius: 16,
} as const;

const lightColors = {
  background: "#F8FAF9",
  surface: "#FFFFFF",
  ink: "#171B18",
  muted: "#535E57",
  line: "#DEE6E0",
  green: "#17643E",
  red: "#A63735",
  redLight: "#FCEDE9",
  blue: "#2B6192",
  blueSurface: "#E8F2FC",
  balance: "#104D38",
  inset: "#F4F7F5",
  selected: "#DCEFE2",
  softGreen: "#EAF5EE",
  primary: "#1B6D45",
  onPrimary: "#FFFFFF",
  inputLine: "#C8D5CC",
  warning: "#80571C",
  warningSurface: "#FFF0CE",
  purple: "#6254A3",
  purpleSurface: "#F1EEFE",
};

const darkColors: typeof lightColors = {
  background: "#181B19",
  surface: "#222723",
  ink: "#F1F5F2",
  muted: "#B9C5BD",
  line: "#3D4840",
  green: "#ACDFB9",
  red: "#FFABA3",
  redLight: "#402724",
  blue: "#91BFEA",
  blueSurface: "#22354A",
  balance: "#123E31",
  inset: "#1C211D",
  selected: "#344F3C",
  softGreen: "#293D30",
  primary: "#B5E4C0",
  onPrimary: "#19281E",
  inputLine: "#65766A",
  warning: "#F1CB8E",
  warningSurface: "#3D301F",
  purple: "#C9BBF8",
  purpleSurface: "#332E49",
};

function makeStyles(colors: typeof lightColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: {
      paddingHorizontal: layout.gutter,
      paddingTop: 20,
      paddingBottom: 36,
      gap: layout.gap,
      width: "100%",
      maxWidth: 680,
      alignSelf: "center",
    },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    between: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
    },
    grow: { flex: 1, minWidth: 0 },
    title: {
      fontSize: 30,
      lineHeight: 37,
      fontWeight: "700",
      letterSpacing: -0.9,
      color: colors.ink,
    },
    subtitle: { fontSize: 15, lineHeight: 22, color: colors.muted },
    sectionTitle: {
      fontSize: 19,
      lineHeight: 26,
      fontWeight: "700",
      color: colors.ink,
      letterSpacing: -0.3,
    },
    label: { fontSize: 14, lineHeight: 20, color: colors.muted },
    body: { fontSize: 15, lineHeight: 22, color: colors.ink },
    bold: { fontWeight: "600" },
    number: { fontVariant: ["tabular-nums"] },
    card: {
      backgroundColor: colors.surface,
      padding: 18,
      borderRadius: layout.panelRadius,
      borderWidth: 1,
      borderColor: colors.line,
      gap: 16,
    },
    input: {
      minHeight: 50,
      paddingHorizontal: 15,
      paddingVertical: 13,
      backgroundColor: colors.inset,
      borderWidth: 1,
      borderColor: colors.inputLine,
      borderRadius: layout.controlRadius,
      fontSize: 16,
      color: colors.ink,
    },
    field: { gap: 8 },
    fieldLabel: { fontSize: 15, color: colors.ink, fontWeight: "600" },
    button: {
      minHeight: 50,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 15,
      backgroundColor: colors.primary,
      boxShadow: "0 3px 7px #103E271A",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: {
      fontSize: 15,
      lineHeight: 20,
      color: colors.onPrimary,
      fontWeight: "600",
      flexShrink: 1,
      textAlign: "center",
    },
    secondaryButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.inputLine,
      boxShadow: "0 1px 2px #103E2708",
    },
    link: {
      fontSize: 14,
      lineHeight: 22,
      color: colors.green,
      fontWeight: "600",
    },
    iconButton: {
      width: 46,
      height: 46,
      borderRadius: layout.controlRadius,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    pill: {
      minHeight: 44,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      borderRadius: layout.controlRadius,
      alignItems: "center",
      justifyContent: "center",
    },
    pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    error: { padding: 14, borderRadius: 12, backgroundColor: colors.redLight },
    errorText: { fontSize: 14, lineHeight: 21, color: colors.red },
    divider: { height: 1, backgroundColor: colors.line },
    badge: {
      alignSelf: "flex-start",
      backgroundColor: colors.inset,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    badgeText: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.muted,
      fontWeight: "500",
    },
  });
}

const themes = {
  light: { colors: lightColors, styles: makeStyles(lightColors), dark: false },
  dark: { colors: darkColors, styles: makeStyles(darkColors), dark: true },
};

export const themeColors = { light: lightColors, dark: darkColors };
const ThemeContext = createContext(themes.light);

export function ThemeProvider({ mode, children }: { mode: ThemeMode; children: ReactNode }) {
  return createElement(ThemeContext.Provider, { value: themes[mode] }, children);
}

export function useTheme() {
  return useContext(ThemeContext);
}
