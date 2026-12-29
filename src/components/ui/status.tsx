import type { SFSymbol } from "expo-symbols";
import type { PropsWithChildren } from "react";
import { ActivityIndicator, View } from "react-native";
import { iconSize } from "../../config/layout";
import { Icon } from "./icon";
import { Text } from "./text";

export function Notice({
  message,
  centered = false,
}: {
  message?: string | null;
  centered?: boolean;
}) {
  return message ? (
    <Text
      selectable
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={`px-4 text-secondary text-danger ${centered ? "text-center" : ""}`}
    >
      {message}
    </Text>
  ) : null;
}

export function Loading() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator accessibilityLabel="Loading" colorClassName="accent-muted" />
    </View>
  );
}

/** A centred message for a screen with nothing else to show. */
export function Empty({
  icon,
  title,
  children,
}: PropsWithChildren<{ icon: SFSymbol; title: string }>) {
  return (
    <View className="items-center gap-5 py-10">
      <Icon name={icon} size={iconSize.xl} color="muted" weight="regular" />
      <Text
        selectable
        accessibilityRole="header"
        className="text-center text-title font-bold text-foreground"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
