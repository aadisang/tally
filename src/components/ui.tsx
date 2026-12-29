import { SymbolView, type SFSymbol } from "expo-symbols";
import {
  Children,
  Fragment,
  isValidElement,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { tap } from "../lib/haptics";
import { easeOutQuad, pressDuration } from "../lib/motion";
import { useColor, type ColorToken } from "../theme/colors";

const continuous = { borderCurve: "continuous" } as const;
/** Open Runde is bundled by the expo-font plugin; iOS picks the face by weight. */
export const fontFamily = "Open Runde";
const rounded = {
  fontFamily,
  fontVariant: ["tabular-nums"],
} satisfies TextProps["style"];

/** Every label in the app: React Native's Text in the app typeface. */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[{ fontFamily }, style]} />;
}

export function Page({
  children,
  centered = false,
}: PropsWithChildren<{ centered?: boolean }>) {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerClassName={`w-full max-w-[640px] self-center gap-7 px-5 pt-2 pb-12 ${centered ? "grow justify-center" : ""}`}
    >
      {children}
    </ScrollView>
  );
}

export function Icon({
  name,
  size = 17,
  color = "foreground",
  weight = "medium",
}: {
  name: SFSymbol;
  size?: number;
  color?: ColorToken;
  weight?: "regular" | "medium" | "semibold" | "bold";
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      weight={weight}
      tintColor={useColor(color)}
      resizeMode="scaleAspectFit"
    />
  );
}

/** Amounts use the rounded system face with fixed-width digits. */
export function Money({ style, ...props }: TextProps) {
  return <Text {...props} style={[rounded, style]} />;
}

const avatarColors = [
  "#0088ff",
  "#34c759",
  "#ff9500",
  "#ff2d55",
  "#af52de",
  "#5856d6",
  "#00b8b0",
  "#ff6b35",
];

export function Avatar({
  name,
  seed = name,
  size = 44,
}: {
  name: string;
  seed?: string;
  size?: number;
}) {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return (
    <View
      accessible={false}
      className="items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: avatarColors[Math.abs(hash) % avatarColors.length],
      }}
    >
      <Text
        allowFontScaling={false}
        className="font-semibold text-white"
        style={{ fontSize: size * 0.42 }}
      >
        {(Array.from(name.trim())[0] ?? "?").toUpperCase()}
      </Text>
    </View>
  );
}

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

export function Section({
  title,
  action,
  children,
}: PropsWithChildren<{ title?: string; action?: ReactNode }>) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View className="gap-2">
      {(title || action) && (
        <View className="min-h-6 flex-row items-center justify-between px-4">
          <Text
            accessibilityRole="header"
            className="text-secondary font-semibold text-muted"
          >
            {title}
          </Text>
          {action}
        </View>
      )}
      <View className="overflow-hidden rounded-card bg-surface" style={continuous}>
        {rows.map((row, index) => (
          <Fragment key={isValidElement(row) ? row.key : index}>
            {index > 0 && (
              <View
                className="ml-4 bg-border"
                style={{ height: StyleSheet.hairlineWidth }}
              />
            )}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

export function Row({
  title,
  value,
  tone = "muted",
  leading,
  trailing,
  onPress,
  selected,
  chevron = false,
  destructive = false,
  disabled = false,
  struck = false,
}: {
  title: string;
  value?: string;
  tone?: "foreground" | "success" | "muted";
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  /** Shows a checkmark when true and reserves its space when false. */
  selected?: boolean;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  struck?: boolean;
}) {
  const content = (
    <>
      {leading}
      <Text
        numberOfLines={1}
        className={`shrink grow text-body ${destructive ? "text-danger" : struck ? "text-muted line-through" : "text-foreground"}`}
      >
        {title}
      </Text>
      {value !== undefined && (
        <Money
          selectable={!onPress}
          numberOfLines={1}
          className={`shrink-0 text-body ${struck ? "text-muted line-through" : tone === "success" ? "text-success" : tone === "foreground" ? "text-foreground" : "text-muted"}`}
        >
          {value}
        </Money>
      )}
      {trailing}
      {selected !== undefined && (
        <View style={{ opacity: selected ? 1 : 0 }}>
          <Icon name="checkmark" color="accent" weight="semibold" />
        </View>
      )}
      {chevron && (
        <Icon name="chevron.right" size={13} color="muted" weight="semibold" />
      )}
    </>
  );
  const layout = "min-h-[52px] flex-row items-center gap-3 px-4 py-2";
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      className={`${layout} active:bg-fill disabled:opacity-40`}
    >
      {content}
    </Pressable>
  ) : (
    <View className={layout}>{content}</View>
  );
}

/** A text field inside a Section. With a label, the value aligns right. */
export function InputRow({
  label,
  leading,
  style,
  multiline,
  ...props
}: TextInputProps & { label?: string; leading?: ReactNode }) {
  return (
    <View className="min-h-[52px] flex-row items-center gap-3 px-4">
      {leading}
      {label !== undefined && (
        <Text numberOfLines={1} className="shrink text-body text-foreground">
          {label}
        </Text>
      )}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        multiline={multiline}
        className={`min-w-20 grow py-3.5 text-body text-foreground ${label !== undefined ? "text-right" : ""}`}
        style={[
          props.keyboardType === "decimal-pad" ? rounded : { fontFamily },
          multiline ? { minHeight: 88, textAlignVertical: "top" } : null,
          style,
        ]}
        {...props}
      />
    </View>
  );
}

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
      ? { opacity: 1 - press.get() * 0.3 }
      : { transform: [{ scale: 1 - press.get() * 0.03 }] },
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
      <Icon name={icon} size={52} color="muted" weight="regular" />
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
