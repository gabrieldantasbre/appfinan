import { View } from "react-native";
import type { CardIcon } from "../lib/cards";
import { useLedgerTheme } from "./ledger-ui";
import { Icon } from "./ui";

export function CardBadge({ icon = "card-outline", size = 44 }: { icon?: CardIcon; size?: number }) {
  const { c } = useLedgerTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.purpleSurface,
      alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={Math.round(size * 0.53)} color={c.purple} />
    </View>
  );
}
