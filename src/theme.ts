import { StyleSheet } from "react-native";
import { createContext, createElement, useContext, type ReactNode } from "react";
import type { ThemeMode } from "./types";

const lightColors = {
  background: "#F5F7FA",
  surface: "#FFFFFF",
  ink: "#172B3A",
  muted: "#657581",
  line: "#E5EBEF",
  green: "#147D60",
  mint: "#D3F5DF",
  navy: "#123B37",
  red: "#BF4D49",
  redLight: "#FCECEA",
  blue: "#3478B6",
  inset: "#EFF3F0",
  selected: "#DFEAE3",
  softGreen: "#EAF4EE",
  primary: "#147D60",
  onPrimary: "#FFFFFF",
  inputLine: "#CCD6D0",
  warning: "#80571C",
  warningSurface: "#FFF0CE",
  purple: "#6254A3",
  purpleSurface: "#F7F7FD",
};

const darkColors: typeof lightColors = {
  background: "#101411",
  surface: "#1B211D",
  ink: "#F0F4EF",
  muted: "#ADBBAF",
  line: "#39443C",
  green: "#79D5A1",
  mint: "#D3F5DF",
  navy: "#123B37",
  red: "#FFABA3",
  redLight: "#402724",
  blue: "#91BFEA",
  inset: "#131915",
  selected: "#2D3C32",
  softGreen: "#233B2D",
  primary: "#238152",
  onPrimary: "#FFFFFF",
  inputLine: "#546157",
  warning: "#F1CB8E",
  warningSurface: "#3D301F",
  purple: "#C9BBF8",
  purpleSurface: "#27233A",
};

function makeStyles(colors: typeof lightColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: {
      paddingHorizontal: 22,
      paddingTop: 18,
      paddingBottom: 32,
      gap: 22,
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
    grow: { flex: 1 },
    title: {
      fontSize: 30,
      lineHeight: 38,
      fontWeight: "700",
      letterSpacing: -1,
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
    body: { fontSize: 16, lineHeight: 23, color: colors.ink },
    bold: { fontWeight: "600" },
    number: { fontVariant: ["tabular-nums"] },
    card: {
      backgroundColor: colors.surface,
      padding: 20,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.line,
      gap: 16,
    },
    input: {
      minHeight: 54,
      paddingHorizontal: 15,
      paddingVertical: 13,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.inputLine,
      borderRadius: 14,
      fontSize: 16,
      color: colors.ink,
    },
    field: { gap: 8 },
    fieldLabel: { fontSize: 15, color: colors.ink, fontWeight: "600" },
    button: {
      minHeight: 54,
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: colors.primary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
    },
    buttonText: {
      fontSize: 16,
      lineHeight: 23,
      color: colors.onPrimary,
      fontWeight: "600",
    },
    secondaryButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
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
      borderRadius: 23,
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
      borderRadius: 24,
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
