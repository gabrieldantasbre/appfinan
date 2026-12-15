import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View,
  type PressableProps, type StyleProp, type ViewStyle,
} from "react-native";
import { useTheme } from "../theme";

const MotionContext = createContext(false);
const useNativeDriver = Platform.OS !== "web";

export function useMotionAllowed() {
  return useContext(MotionContext);
}

export function MotionProvider({ children }: { children: ReactNode }) {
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
  return <MotionContext.Provider value={allowed}>{children}</MotionContext.Provider>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ActionPressable({ style, ...props }: Omit<PressableProps, "style" | "onPressIn" | "onPressOut"> & {
  style?: StyleProp<ViewStyle>;
}) {
  const motion = useMotionAllowed();
  const [press] = useState(() => new Animated.Value(0));
  function feedback(pressed: boolean) {
    const toValue = pressed ? 1 : 0;
    if (!motion) return press.setValue(toValue);
    Animated.timing(press, {
      toValue, duration: pressed ? 75 : 155, easing: Easing.out(Easing.cubic), useNativeDriver, isInteraction: false,
    }).start();
  }
  return (
    <AnimatedPressable accessibilityRole="button" {...props}
      onPressIn={() => feedback(true)} onPressOut={() => feedback(false)}
      style={[style, !props.disabled && {
        opacity: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.78] }),
        transform: [{ scale: motion ? press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) : 1 }],
      }]} />
  );
}

export function LoadingBars({ color, size = 20 }: { color: string; size?: number }) {
  const enabled = useMotionAllowed();
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) return;
    phase.setValue(0);
    const animation = Animated.loop(Animated.timing(phase, {
      toValue: 5, duration: 1100, easing: Easing.linear, useNativeDriver, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [enabled, phase]);
  return (
    <View aria-hidden style={{ width: size, height: size, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      {[0, 1, 2, 3].map(index => (
        <Animated.View key={index} style={{
          width: size * 0.16, height: size, borderRadius: size, backgroundColor: color,
          transform: [{ scaleY: enabled ? phase.interpolate({
            inputRange: [index, index + 1, index + 2], outputRange: [0.3, 1, 0.3], extrapolate: "clamp",
          }) : 0.35 + index * 0.2 }],
        }} />
      ))}
    </View>
  );
}

export function LoadingFeedback({ label }: { label: string }) {
  const { colors, styles: s } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} aria-busy
      style={{ alignItems: "center", gap: 12 }}>
      <LoadingBars color={colors.green} size={32} />
      <Text accessibilityLiveRegion="polite" style={s.subtitle}>{label}</Text>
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
