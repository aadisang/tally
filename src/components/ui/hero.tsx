import { View } from "react-native";
import { Money, Text } from "./text";

/** A label above one large figure: the anchor of a screen. */
export function Hero({
  label,
  value,
  tone = "foreground",
  struck = false,
}: {
  label: string;
  value: string;
  tone?: "foreground" | "success" | "muted";
  struck?: boolean;
}) {
  const color =
    tone === "success"
      ? "text-success"
      : tone === "muted"
        ? "text-muted"
        : "text-foreground";
  return (
    <View className="gap-1 pt-2">
      <Text className="text-secondary font-medium text-muted">{label}</Text>
      <Money
        selectable
        accessibilityRole="header"
        adjustsFontSizeToFit
        numberOfLines={1}
        className={`text-hero font-bold tracking-tight ${color} ${struck ? "line-through" : ""}`}
      >
        {value}
      </Money>
    </View>
  );
}
