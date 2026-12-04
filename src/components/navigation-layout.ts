import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const sidebarWidth = 248;

export function useNavigationLayout() {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const desktop = width >= 1024;
  return {
    desktop,
    contentWidth: width - left - right - (desktop ? sidebarWidth : 0),
  };
}
