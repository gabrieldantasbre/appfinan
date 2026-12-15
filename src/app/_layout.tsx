import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BrandMark } from "../components/BrandMark";
import { LoadingFeedback, MotionProvider } from "../components/Motion";
import { Button } from "../components/ui";
import { AuthProvider, useAuth } from "../state/AuthProvider";
import { FinanceProvider, useFinance } from "../state/FinanceProvider";
import { FinanAIProvider } from "../state/FinanAIProvider";
import { RemindersProvider } from "../state/RemindersProvider";
import { ThemeProvider, useTheme } from "../theme";

export { ErrorBoundary } from "expo-router";

function Navigation() {
  const { colors, styles: s } = useTheme();
  const { ready, loadError, reload } = useFinance();
  const auth = useAuth();
  if (!auth.ready || !ready)
    return (
      <View
        style={[
          s.screen,
          {
            justifyContent: "center",
            alignItems: "center",
            padding: 28,
            gap: 18,
          },
        ]}
      >
        <BrandMark size={48} />
        <Text style={s.title}>Finan</Text>
        {loadError ? (
          <>
            <Text style={[s.subtitle, { textAlign: "center" }]}>
              Não foi possível abrir seus dados. Eles não foram substituídos.
              Tente novamente.
            </Text>
            <Button title="Tentar novamente" onPress={() => void reload()} />
          </>
        ) : (
          <LoadingFeedback label={auth.ready ? "Carregando seus dados" : "Verificando sua sessão"} />
        )}
      </View>
    );
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={!auth.enabled || Boolean(auth.session)} redirectTo="/login">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="transaction" options={{ presentation: "modal" }} />
        <Stack.Screen name="account" options={{ presentation: "modal" }} />
        <Stack.Screen name="card" options={{ presentation: "modal" }} />
        <Stack.Screen name="category" options={{ presentation: "modal" }} />
        <Stack.Screen name="purchase" options={{ presentation: "modal" }} />
        <Stack.Screen name="planning" options={{ presentation: "modal" }} />
        <Stack.Screen name="goal" options={{ presentation: "modal" }} />
        <Stack.Screen name="investment-operation" options={{ presentation: "modal" }} />
        <Stack.Screen name="vault" options={{ presentation: "modal" }} />
        <Stack.Screen name="stock-quote" options={{ presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!auth.enabled || !auth.session} redirectTo="/">
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

function ThemedApp() {
  const { data } = useFinance();
  return (
    <ThemeProvider mode={data.settings.theme}>
      <StatusBar style={data.settings.theme === "dark" ? "light" : "dark"} />
      <Navigation />
    </ThemeProvider>
  );
}

function ScopedFinances() {
  const { enabled, session } = useAuth();
  const profileId = session?.user.id;
  return (
    <FinanceProvider key={profileId ?? (enabled ? "guest" : "local")} profileId={profileId} enabled={!enabled || Boolean(profileId)}>
      <FinanAIProvider><RemindersProvider><ThemedApp /></RemindersProvider></FinanAIProvider>
    </FinanceProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MotionProvider>
        <AuthProvider><ScopedFinances /></AuthProvider>
      </MotionProvider>
    </SafeAreaProvider>
  );
}
