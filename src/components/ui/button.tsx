import type { SFSymbol } from "expo-symbols";
import { Children, type PropsWithChildren } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  easeOutQuad,
  pressDim,
  pressDuration,
  pressScale,
} from "../../config/motion";
import { tap } from "../../lib/haptics";
import type { ColorToken } from "../../lib/theme";
import { Icon } from "./icon";
import { continuous, Text } from "./text";

export function Button({
  title,
  onPress,
  icon,
  disabled = false,
  destructive = false,
  variant = "plain",
}: {
  title: string;
  onPress: () => void;
  icon?: SFSymbol;
  disabled?: boolean;
  destructive?: boolean;
  variant?: "plain" | "tinted" | "filled" | "contrast";
}) {
  // Press feedback is felt, not seen. Reduced motion dims instead of shrinking.
  const still = useReducedMotion();
  const press = useSharedValue(0);
  const pressed = useAnimatedStyle(() =>
    still
      ? { opacity: 1 - press.get() * pressDim }
      : { transform: [{ scale: 1 - press.get() * pressScale }] },
  );
  const settle = (value: number) =>
    press.set(
      withTiming(value, {
        duration: pressDuration,
        easing: easeOutQuad,
        reduceMotion: ReduceMotion.Never,
      }),
    );
  const tone: ColorToken = destructive
    ? "danger"
    : variant === "filled"
      ? "on-accent"
      : variant === "contrast"
        ? "background"
        : variant === "tinted"
        ? "foreground"
        : "accent";
  const text = {
    danger: "text-danger",
    "on-accent": "text-on-accent",
    foreground: "text-foreground",
    background: "text-background",
    accent: "text-accent",
  }[tone as "danger" | "on-accent" | "foreground" | "background" | "accent"];
  const shape =
    variant === "filled"
      ? "min-h-[50px] rounded-full bg-accent px-6"
      : variant === "contrast"
        ? "min-h-[50px] rounded-full bg-foreground px-6"
        : variant === "tinted"
          ? "min-h-[50px] rounded-full bg-surface px-6"
        : "min-h-11 px-2";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => settle(1)}
      onPressOut={() => settle(0)}
      onPress={() => {
        if (variant !== "plain") tap();
        onPress();
      }}
      className={`disabled:opacity-40 ${variant === "plain" ? "active:opacity-50" : ""}`}
    >
      <Animated.View
        className={`flex-row items-center justify-center gap-2 ${shape}`}
        style={[continuous, pressed]}
      >
        {icon && <Icon name={icon} color={tone} weight="semibold" />}
        <Text numberOfLines={1} className={`text-body font-semibold ${text}`}>
          {title}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** Buttons side by side, each taking an equal share. */
export function Actions({ children }: PropsWithChildren) {
  return (
    <View className="flex-row gap-3">
      {Children.map(children, (child) => (
        <View className="flex-1">{child}</View>
      ))}
    </View>
  );
}
