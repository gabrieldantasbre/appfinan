import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from "react-native";
import { useTheme } from "../theme";

export function useMotionAllowed() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") {
      const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => setAllowed(!preference.matches);
      update();
      preference.addEventListener("change", update);
      return () => preference.removeEventListener("change", update);
    }
    let active = true;
    const update = (reduced: boolean) => { if (active) setAllowed(!reduced); };
    void AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => { active = false; subscription.remove(); };
  }, []);
  return allowed;
}

export function LoadingFeedback({ label }: { label: string }) {
  const { colors, styles: s } = useTheme();
  const enabled = useMotionAllowed();
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) return;
    const animation = Animated.loop(Animated.timing(phase, {
      toValue: 3, duration: 960, easing: Easing.linear, useNativeDriver: Platform.OS !== "web", isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [enabled, phase]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}
      style={{ alignItems: "center", gap: 12 }}>
      <View style={[s.row, { gap: 6 }]}>
        {[0, 1, 2].map((index) => (
          <Animated.View key={index} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green,
            opacity: enabled ? phase.interpolate({
              inputRange: [index, index + 0.5, index + 1], outputRange: [0.32, 1, 0.32], extrapolate: "clamp",
            }) : 1 }} />
        ))}
      </View>
      <Text style={s.subtitle}>{label}</Text>
    </View>
  );
}

export function UsageBar({ fraction, color, track, enabled }: {
  fraction: number; color: string; track: string; enabled: boolean;
}) {
  const [progress] = useState(() => new Animated.Value(fraction));
  useEffect(() => {
    if (!enabled) return progress.setValue(fraction);
    const animation = Animated.timing(progress, {
      toValue: fraction, duration: 360, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web", isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [enabled, fraction, progress]);
  return (
    <View style={{ height: 7, borderRadius: 8, backgroundColor: track, overflow: "hidden" }}>
      <Animated.View style={{ flex: 1, borderRadius: 8, backgroundColor: color, transformOrigin: "left center",
        transform: [{ scaleX: progress }] }} />
    </View>
  );
}

export function FadeIn({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const [opacity] = useState(() => new Animated.Value(enabled ? 0 : 1));
  useEffect(() => {
    if (!enabled) return;
    const animation = Animated.timing(opacity, { toValue: 1, duration: 180,
      useNativeDriver: Platform.OS !== "web", isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [enabled, opacity]);
  return <Animated.View style={{ opacity: enabled ? opacity : 1 }}>{children}</Animated.View>;
}
