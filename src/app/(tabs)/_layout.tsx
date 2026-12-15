import { router, Tabs, usePathname } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FinanAIChat } from "../../components/FinanAIChat";
import { FinanAILauncher } from "../../components/FinanAILauncher";
import { useMotionAllowed } from "../../components/Motion";
import { destinations, ResponsiveTabBar } from "../../components/ResponsiveTabBar";
import { useNavigationLayout } from "../../components/navigation-layout";
import { useTheme } from "../../theme";

export default function TabLayout() {
  const { colors } = useTheme();
  const motion = useMotionAllowed();
  const { desktop, contentWidth } = useNavigationLayout();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [panel, setPanel] = useState<"closed" | "open" | "wide" | "minimized">("closed");
  const showLauncher = pathname !== "/assistant" && pathname !== "/reports";
  const panelVisible = panel === "open" || panel === "wide";

  function showAssistant(view: "chat" | "guides") {
    setPanel("closed");
    router.navigate({ pathname: "/assistant", params: { view } });
  }

  return (
    <View style={styles.layout}>
      <Tabs
        backBehavior={Platform.OS === "web" ? "fullHistory" : "firstRoute"}
        tabBar={(props) => <ResponsiveTabBar {...props} desktop={desktop} />}
        screenOptions={{
          headerShown: false,
          animation: motion ? "fade" : "none",
          tabBarPosition: desktop ? "left" : "bottom",
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {Object.entries(destinations).map(([name, { title }]) => (
          <Tabs.Screen key={name} name={name} options={{ title }} />
        ))}
      </Tabs>
      {desktop && showLauncher && (
        <>
          {!panelVisible && (
            <View style={[styles.launcher, { right: insets.right + 22, bottom: insets.bottom + 20 }]}>
              <FinanAILauncher resume={panel === "minimized"} onPress={() => setPanel("open")} />
            </View>
          )}
          {panel !== "closed" && (
            <View accessibilityLabel="Painel do Finan AI"
              style={[styles.panel, {
                display: panelVisible ? "flex" : "none",
                width: Math.min(panel === "wide" ? 684 : 454, contentWidth - 32),
                right: insets.right + 16,
                top: insets.top + 14,
                bottom: insets.bottom + 14,
                borderColor: colors.inputLine,
                backgroundColor: colors.background,
              }]}>
              <FinanAIChat
                panel
                widened={panel === "wide"}
                onWiden={() => setPanel(panel === "wide" ? "open" : "wide")}
                onMinimize={() => setPanel("minimized")}
                onClose={() => setPanel("closed")}
                onFullScreen={() => showAssistant("chat")}
                onGuides={() => showAssistant("guides")}
                onReports={() => {
                  setPanel("closed");
                  router.navigate({ pathname: "/reports", params: { view: "ai" } });
                }}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1 },
  launcher: { position: "absolute", zIndex: 5 },
  panel: {
    position: "absolute", zIndex: 5, borderWidth: 1, borderRadius: 20,
    overflow: "hidden", elevation: 8, boxShadow: "0px 10px 28px #00000038",
  },
});
