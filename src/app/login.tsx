import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState, type ComponentRef } from "react";
import {
  Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrandMark } from "../components/BrandMark";
import { LoadingBars } from "../components/Motion";
import { Icon } from "../components/ui";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, normalizeEmail, validNewPassword } from "../lib/auth-validation";
import { currency } from "../lib/finance";
import { useAuth } from "../state/AuthProvider";
import { layout, themeColors } from "../theme";

const chart = require("../../assets/login-balance.png");
const googleMark = require("../../assets/google-mark.png");

const light = themeColors.light;
const colors = {
  background: light.background, text: light.ink, muted: light.muted, green: light.green,
  field: light.surface, border: light.inputLine, panel: light.softGreen,
  chart: light.surface, metric: light.inset, error: light.red,
};

const exampleMetrics = [
  { label: "Saldo total", cents: 485000, color: colors.text },
  { label: "Receitas", cents: 609000, color: colors.green },
  { label: "Despesas", cents: 124000, color: colors.error },
];

export default function LoginScreen() {
  const auth = useAuth();
  const { width, height } = useWindowDimensions();
  const desktop = width >= 1024;
  const compact = width < 360;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [mode, setMode] = useState<"login" | "register" | "recover" | "code">("login");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [issuedCode, setIssuedCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; field?: "email" | "password" } | null>(null);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const submitting = useRef(false);
  const heading = {
    login: "Bem-vindo de volta.",
    register: "Crie sua conta.",
    recover: "Recupere sua conta.",
    code: "Guarde seu código.",
  }[mode];
  const subtitle = {
    login: "Entre para continuar no Finan.",
    register: "Cadastre seu e-mail e escolha uma senha.",
    recover: "Use o código recebido ao criar sua conta para escolher uma nova senha.",
    code: "Você vai precisar deste código se esquecer sua senha.",
  }[mode];

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  function openMode(newMode: "login" | "register" | "recover") {
    setMode(newMode);
    setPassword("");
    setRecoveryCode("");
    setIssuedCode("");
    setShowPassword(false);
    setFeedback(null);
  }

  async function submit() {
    if (submitting.current) return;
    const address = normalizeEmail(email);
    if (!address) {
      setFeedback({ field: "email", text: "Informe um e-mail válido." });
      emailInput.current?.focus();
      return;
    }
    if (password.length === 0) {
      setFeedback({ field: "password", text: "Informe sua senha." });
      passwordInput.current?.focus();
      return;
    }
    if (mode !== "login" && !validNewPassword(password)) {
      setFeedback({ field: "password", text: `Use uma senha de pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` });
      passwordInput.current?.focus();
      return;
    }
    if (mode === "recover" && !/^[A-Za-z0-9_-]{43}$/.test(recoveryCode.trim())) {
      setFeedback({ text: "Informe o código de recuperação completo." });
      return;
    }
    submitting.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setFeedback(null);
    try {
      if (mode === "login") {
        await auth.login(address, password, remember);
      } else if (mode === "register" || mode === "recover") {
        const code = mode === "register" ? await auth.register(address, password) : await auth.recover(address, recoveryCode.trim(), password);
        setIssuedCode(code);
        setMode("code");
      }
      setPassword("");
      setRecoveryCode("");
      setShowPassword(false);
    } catch (cause) {
      setFeedback({ text: cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente." });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.layout, desktop && styles.desktopLayout]}>
            {desktop && <Showcase compact={width < 1250} />}
            <View style={[
              styles.loginColumn, compact && styles.compactColumn,
              Platform.OS === "web" && !desktop && height >= 780 && styles.tallMobileWeb,
              desktop && styles.desktopColumn,
              desktop && width < 1250 && styles.compactDesktopColumn,
            ]}>
              <View>
                <View style={[styles.header, desktop && styles.desktopHeader]}>
                  {desktop ? <Text style={[styles.kicker, styles.centeredKicker]}>ACESSO À CONTA</Text> : <LoginBrand />}
                  {!auth.enabled && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Voltar ao Finan" onPress={leave}
                      style={({ pressed }) => [styles.iconButton, desktop && styles.desktopBack, pressed && styles.pressed]}>
                      <Icon name="arrow-back-outline" size={20} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
                <View style={[styles.intro, desktop && styles.desktopIntro]}>
                  <Text accessibilityRole="header" style={[styles.title, desktop && styles.desktopTitle]}>
                    {heading}
                  </Text>
                  <Text style={styles.subtitle}>{subtitle}</Text>
                </View>
                {mode === "code" ? (
                  <View style={styles.form}>
                    <Text selectable style={styles.recoverySecret}>{issuedCode}</Text>
                    <Pressable accessibilityRole="button" onPress={() => openMode("login")} style={styles.primaryButton}>
                      <Text style={styles.primaryLabel}>Já guardei o código</Text>
                    </Pressable>
                  </View>
                ) : <View style={styles.form}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>E-mail</Text>
                    <View style={[styles.inputShell, focusedField === "email" && styles.focused, feedback?.field === "email" && styles.invalid]}>
                      <Icon name="mail-outline" size={20} color={colors.muted} />
                      <TextInput ref={emailInput} accessibilityLabel="E-mail" value={email}
                        onChangeText={(value) => { setEmail(value); setFeedback(null); }}
                        placeholder="Seu e-mail" placeholderTextColor={colors.muted} selectionColor={colors.green}
                        keyboardType="email-address" keyboardAppearance="light" autoCapitalize="none" autoComplete={auth.enabled ? "email" : "off"}
                        editable={!busy}
                        autoCorrect={false} maxLength={254} returnKeyType="next" submitBehavior="submit"
                        onFocus={() => setFocusedField("email")} onBlur={() => setFocusedField(null)}
                        onSubmitEditing={() => passwordInput.current?.focus()} style={styles.input} />
                    </View>
                  </View>
                  {mode === "recover" && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Código de recuperação</Text>
                      <View style={styles.inputShell}>
                        <Icon name="key-outline" size={20} color={colors.muted} />
                        <TextInput accessibilityLabel="Código de recuperação" value={recoveryCode} onChangeText={setRecoveryCode}
                          placeholder="Cole seu código" placeholderTextColor={colors.muted} autoCapitalize="none"
                          autoComplete="off" autoCorrect={false} secureTextEntry maxLength={60} editable={!busy} style={styles.input} />
                      </View>
                    </View>
                  )}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{mode === "recover" ? "Nova senha" : "Senha"}</Text>
                    <View style={[styles.inputShell, styles.passwordShell, focusedField === "password" && styles.focused, feedback?.field === "password" && styles.invalid]}>
                      <Icon name="lock-closed-outline" size={20} color={colors.muted} />
                      <TextInput ref={passwordInput} accessibilityLabel="Senha" value={password}
                        onChangeText={(value) => { setPassword(value); setFeedback(null); }}
                        placeholder={mode === "login" ? "Digite sua senha" : `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres`}
                        placeholderTextColor={colors.muted} selectionColor={colors.green}
                        secureTextEntry={!showPassword} keyboardAppearance="light" autoCapitalize="none"
                        autoComplete={!auth.enabled ? "off" : mode === "login" ? "current-password" : "new-password"} editable={!busy}
                        onFocus={() => setFocusedField("password")} onBlur={() => setFocusedField(null)}
                        autoCorrect={false} maxLength={MAX_PASSWORD_LENGTH} returnKeyType="go" onSubmitEditing={() => void submit()} style={styles.input} />
                      <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        onPress={() => setShowPassword((current) => !current)}
                        style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                        <Icon name={showPassword ? "eye-off-outline" : "eye-outline"} size={21} color={colors.muted} />
                      </Pressable>
                    </View>
                  </View>
                  {mode === "login" && <View style={styles.options}>
                    <Pressable accessibilityRole="checkbox" accessibilityLabel="Lembrar de mim" aria-checked={remember}
                      onPress={() => setRemember((current) => !current)} style={styles.remember}>
                      <View style={[styles.checkbox, remember && styles.checkboxOn]}>
                        {remember && <Icon name="checkmark" size={14} color={colors.background} />}
                      </View>
                      <Text style={styles.smallMuted}>Lembrar de mim</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel="Esqueci minha senha"
                      disabled={busy} onPress={() => openMode("recover")} style={styles.textButton}>
                      <Text style={styles.smallLink}>Esqueci minha senha</Text>
                    </Pressable>
                  </View>}
                  {feedback && (
                    <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
                      style={[styles.feedback, feedback.field && styles.fieldError]}>{feedback.text}</Text>
                  )}
                  {auth.connectionError && !feedback && <Text accessibilityRole="alert" style={styles.feedback}>{auth.connectionError}</Text>}
                  <Pressable accessibilityRole="button"
                    accessibilityLabel={mode === "login" ? "Entrar" : mode === "register" ? "Cadastrar" : "Redefinir senha"}
                    aria-busy={busy} disabled={busy} onPress={() => void submit()}
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
                    <Text style={styles.primaryLabel}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : mode === "register" ? "Cadastrar" : "Redefinir senha"}</Text>
                    <View style={styles.enterArrow}>{busy ? <LoadingBars color={colors.background} /> : <Icon name="arrow-forward" color={colors.background} size={21} />}</View>
                  </Pressable>
                </View>}
                {mode === "login" && <View style={styles.social}>
                  <View style={styles.separator}>
                    <View style={styles.rule} />
                    <Text style={styles.smallMuted}>ou continue com</Text>
                    <View style={styles.rule} />
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Continuar com Google"
                    disabled={busy} onPress={() => setFeedback({ text: "O acesso com Google depende da configuração do provedor Google." })}
                    style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}>
                    <Image source={googleMark} accessible={false} style={styles.googleIcon} />
                    <Text style={styles.googleLabel}>Continuar com Google</Text>
                  </Pressable>
                  <View style={styles.signUp}>
                    <Text style={styles.footerLabel}>Ainda não tem conta?</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Criar conta"
                      disabled={busy} onPress={() => openMode("register")} style={styles.textButton}>
                      <Text style={styles.link}>Criar conta</Text>
                    </Pressable>
                  </View>
                </View>}
                {(mode === "register" || mode === "recover") && (
                  <Pressable accessibilityRole="button" accessibilityLabel="Voltar para entrar" disabled={busy}
                    onPress={() => openMode("login")} style={[styles.textButton, styles.centeredAction]}>
                    <Text style={styles.link}>Voltar para entrar</Text>
                  </Pressable>
                )}
              </View>
              <View style={styles.footer}>
                <Pressable accessibilityRole="button" accessibilityLabel="Privacidade e segurança" aria-expanded={privacyOpen}
                  onPress={() => setPrivacyOpen((open) => !open)} style={styles.privacy}>
                  <Icon name="shield-checkmark-outline" size={20} color={colors.muted} />
                  <Text style={styles.footerLabel}>Privacidade e segurança</Text>
                </Pressable>
                {privacyOpen && (
                  <Text style={styles.feedback}>
                    Os registros financeiros ficam neste aparelho. O serviço de acesso guarda o e-mail e um hash da senha.
                  </Text>
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function LoginBrand() {
  return (
    <View style={styles.brand}>
      <BrandMark size={48} appearance="light" />
      <Text accessibilityLabel="Finan" style={styles.brandName}>finan.</Text>
    </View>
  );
}

function Showcase({ compact }: { compact: boolean }) {
  return (
    <View style={[styles.showcase, compact && styles.compactShowcase]}>
      {[660, 560, 460].map((size) => (
        <View key={size} pointerEvents="none" style={[styles.orbit, { width: size, height: size, top: 136 - size / 2, right: 68 - size / 2 }]} />
      ))}
      <LoginBrand />
      <View style={[styles.pitch, compact && styles.compactPitch]}>
        <Text style={styles.kicker}>CLAREZA EM CADA DECISÃO</Text>
        <Text style={[styles.pitchTitle, compact && styles.compactPitchTitle]}>
          Seu dinheiro.{"\n"}Suas escolhas.{"\n"}<Text style={styles.pitchHighlight}>Seu futuro.</Text>
        </Text>
        <Text style={styles.pitchBody}>Organize suas finanças e acompanhe seus objetivos com a inteligência do Finan.</Text>
      </View>
      <View style={[styles.example, compact && styles.compactExample]}>
        <View style={styles.exampleHeader}>
          <Text style={styles.kicker}>VISÃO GERAL</Text>
          <Text style={styles.exampleNote}>Exemplo com dados fictícios</Text>
        </View>
        <View style={[styles.metrics, compact && styles.compactMetrics]}>
          {exampleMetrics.map(({ label, cents, color }) => (
            <View key={label} style={[styles.metric, compact && styles.compactMetric]}>
              <Text style={styles.smallMuted}>{label}</Text>
              <Text style={[styles.metricValue, { color }, compact && styles.compactMetricValue]}>{currency(cents)}</Text>
            </View>
          ))}
        </View>
        <View>
          <Text style={styles.label}>Evolução do saldo</Text>
          <Image source={chart} accessible={false} resizeMode="stretch" style={styles.chart} />
        </View>
      </View>
      <Text style={styles.showcaseFooter}>Finanças pessoais · Planejamento · Finan AI</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  layout: { flex: 1, width: "100%", maxWidth: 1650, alignSelf: "center" },
  desktopLayout: { flexDirection: "row", padding: 24 },
  loginColumn: { flex: 1, width: "100%", maxWidth: 510, alignSelf: "center", paddingHorizontal: 28, paddingTop: 32, paddingBottom: 23 },
  compactColumn: { paddingHorizontal: 20 },
  tallMobileWeb: { paddingTop: 70, paddingBottom: 35 },
  desktopColumn: { maxWidth: 450, width: "auto", flex: 1, alignSelf: "stretch", marginHorizontal: "auto", paddingHorizontal: 0, paddingTop: 50, paddingBottom: 31 },
  compactDesktopColumn: { maxWidth: 370, marginHorizontal: 28 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  desktopHeader: { position: "relative", justifyContent: "center", minHeight: 36 },
  desktopBack: { position: "absolute", right: 0 },
  centeredKicker: { textAlign: "center" },
  iconButton: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  brand: { flexDirection: "row", gap: 12, alignItems: "center" },
  brandName: { color: colors.text, fontSize: 36, lineHeight: 44, fontWeight: "700", letterSpacing: -0.8 },
  kicker: { color: colors.green, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  intro: { gap: 5, marginTop: 24 },
  desktopIntro: { marginTop: 38 },
  title: { color: colors.text, fontSize: 32, lineHeight: 39, fontWeight: "800", letterSpacing: -1.1 },
  desktopTitle: { fontSize: 36, lineHeight: 43 },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  form: { marginTop: 26, gap: 12 },
  fieldGroup: { gap: 7 },
  label: { color: colors.text, fontSize: 14, lineHeight: 19, fontWeight: "600" },
  inputShell: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, borderWidth: 1, borderRadius: layout.controlRadius, borderColor: colors.border, backgroundColor: colors.field },
  passwordShell: { paddingRight: 3 },
  focused: { borderColor: colors.green },
  invalid: { borderColor: colors.error },
  input: { flex: 1, minWidth: 0, minHeight: 49, fontSize: 15, color: colors.text },
  options: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginTop: -10, marginBottom: -5, columnGap: 5 },
  remember: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 44 },
  checkbox: { width: 19, height: 19, borderRadius: 4, borderWidth: 1, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: colors.green, borderColor: colors.green },
  textButton: { minHeight: 44, justifyContent: "center" },
  centeredAction: { alignItems: "center", marginTop: 8 },
  smallMuted: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  smallLink: { color: colors.green, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  link: { color: colors.green, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  feedback: { color: colors.muted, fontSize: 13, lineHeight: 19, padding: 10, borderRadius: 10, backgroundColor: colors.field },
  fieldError: { color: colors.error },
  recoverySecret: { color: colors.green, padding: 16, backgroundColor: colors.field, borderRadius: 12, fontSize: 16, lineHeight: 24 },
  primaryButton: { minHeight: 54, position: "relative", paddingHorizontal: 44, paddingVertical: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.green, borderRadius: 13 },
  primaryLabel: { color: colors.background, fontSize: 16, fontWeight: "700" },
  enterArrow: { position: "absolute", right: 16 },
  pressed: { opacity: 0.74 },
  social: { marginTop: 22, gap: 12 },
  separator: { flexDirection: "row", gap: 20, alignItems: "center" },
  rule: { height: 1, flex: 1, backgroundColor: colors.border },
  googleButton: { minHeight: 53, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.border },
  googleLabel: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: "700", flexShrink: 1 },
  googleIcon: { width: 18, height: 18 },
  signUp: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 16, marginTop: -4 },
  footer: { marginTop: "auto", paddingTop: 46, gap: 4 },
  privacy: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  footerLabel: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  showcase: { width: "53.5%", position: "relative", overflow: "hidden", borderRadius: 28, backgroundColor: colors.panel, paddingHorizontal: 40, paddingTop: 36, paddingBottom: 30 },
  compactShowcase: { width: "52%", paddingHorizontal: 28, paddingTop: 28 },
  orbit: { position: "absolute", borderWidth: 1, borderColor: light.line, borderRadius: 500 },
  pitch: { marginTop: 60, gap: 8 },
  compactPitch: { marginTop: 42 },
  pitchTitle: { color: colors.text, fontSize: 54, lineHeight: 60, fontWeight: "700", letterSpacing: -0.6 },
  compactPitchTitle: { fontSize: 43, lineHeight: 50 },
  pitchHighlight: { color: colors.green },
  pitchBody: { maxWidth: 408, color: colors.muted, fontSize: 16, lineHeight: 26, marginTop: 12 },
  example: { borderRadius: 20, borderWidth: 1, borderColor: light.line, backgroundColor: colors.chart, padding: 23, gap: 19, marginTop: 38 },
  compactExample: { padding: 16, marginTop: 26 },
  exampleHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  exampleNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  metrics: { flexDirection: "row", gap: 18 },
  compactMetrics: { gap: 8 },
  metric: { flex: 1, minWidth: 0, minHeight: 76, backgroundColor: colors.metric, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, gap: 3 },
  compactMetric: { paddingHorizontal: 8 },
  metricValue: { fontSize: 22, lineHeight: 28, fontWeight: "700", fontVariant: ["tabular-nums"] },
  compactMetricValue: { fontSize: 17, lineHeight: 23 },
  chart: { width: "100%", height: 122, marginTop: -12 },
  showcaseFooter: { color: colors.muted, fontSize: 12, lineHeight: 18, paddingTop: 28, marginTop: "auto" },
});
