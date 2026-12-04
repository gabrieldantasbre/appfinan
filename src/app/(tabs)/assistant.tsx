import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AssistantGuides } from "../../components/AssistantGuides";
import { FinanAIChat } from "../../components/FinanAIChat";
import { useLedgerTheme } from "../../components/ledger-ui";

export default function AssistantScreen() {
  const { c } = useLedgerTheme();
  const { view } = useLocalSearchParams<{ view?: string }>();

  if (view === "guides") {
    return <AssistantGuides onBack={() => router.setParams({ view: "chat" })} />;
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.background }}>
      <FinanAIChat
        key={view === "settings" ? "settings" : "chat"}
        initialSection={view === "settings" ? "settings" : "chat"}
        onBack={() => router.canGoBack() ? router.back() : router.navigate("/")}
        onGuides={() => router.setParams({ view: "guides" })}
      />
    </SafeAreaView>
  );
}
