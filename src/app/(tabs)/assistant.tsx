import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AssistantGuides } from "../../components/AssistantGuides";
import { FinanAIChat } from "../../components/FinanAIChat";
import { useLedgerTheme } from "../../components/ledger-ui";
import { isISODate } from "../../lib/dates";
import { analysisShortcuts } from "../../lib/finan-ai/analysis-shortcuts";

type AssistantParams = { view?: string; analysis?: string; period?: string };

export default function AssistantScreen() {
  const { c } = useLedgerTheme();
  const { view, analysis, period } = useLocalSearchParams<AssistantParams>();
  const navigation = useNavigation<{ setParams: (params: AssistantParams) => void }>();

  if (view === "guides") {
    return <AssistantGuides onBack={() => router.setParams({ view: "chat" })} />;
  }
  const shortcut = view === "chat" ? analysisShortcuts.find(({ id }) => id === analysis) : undefined;
  const initialInput = shortcut && period && isISODate(`${period}-01`)
    ? `${shortcut.question.replace(/\?$/, "")} em ${period}?` : shortcut?.question;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.background }}>
      <FinanAIChat
        key={view === "settings" ? "settings" : initialInput ?? "chat"}
        initialSection={view === "settings" ? "settings" : "chat"}
        initialInput={initialInput}
        onSendDraft={shortcut ? () => navigation.setParams({ analysis: undefined, period: undefined }) : undefined}
        onBack={() => router.canGoBack() ? router.back() : router.navigate("/")}
        onGuides={() => router.setParams({ view: "guides" })}
        onReports={() => router.navigate({ pathname: "/reports", params: { view: "ai" } })}
      />
    </SafeAreaView>
  );
}
