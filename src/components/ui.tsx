import type { PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

export function Page({ children }: PropsWithChildren) {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerClassName="w-full max-w-[720px] self-center gap-5 p-5 pb-12"
    >
      {children}
    </ScrollView>
  );
}
export function Card({ children }: PropsWithChildren) {
  return (
    <View
      className="gap-4 rounded-card bg-surface p-5"
      style={{ borderCurve: "continuous" }}
    >
      {children}
    </View>
  );
}
export function Label({
  children,
  secondary = false,
}: PropsWithChildren<{ secondary?: boolean }>) {
  return (
    <Text
      selectable
      className={secondary ? "text-secondary text-muted" : "text-body text-foreground"}
    >
      {children}
    </Text>
  );
}
export function Heading({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="header" className="text-title font-semibold text-foreground">
      {children}
    </Text>
  );
}
export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="gap-2">
      <Label secondary>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        className="min-h-12 rounded-control border border-border bg-background px-4 py-3 text-body text-foreground focus:border-accent"
        style={[{ borderCurve: "continuous" }, style]}
        {...props}
      />
    </View>
  );
}
export function Button({
  title,
  onPress,
  disabled = false,
  destructive = false,
  variant = "plain",
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  variant?: "plain" | "filled";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={variant === "filled"
        ? "min-h-14 items-center justify-center rounded-control bg-accent px-5 py-3 active:opacity-70 disabled:opacity-40"
        : "min-h-11 justify-center py-2.5 active:opacity-60 disabled:opacity-40"}
      style={{ borderCurve: "continuous" }}
    >
      <Text className={destructive
        ? "text-body font-semibold text-danger"
        : variant === "filled"
          ? "text-body font-semibold text-on-accent"
          : "text-body font-semibold text-accent"}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Notice({ message }: { message?: string | null }) {
  return message ? (
    <Text selectable accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-secondary text-danger">
      {message}
    </Text>
  ) : null;
}
export function Loading() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator accessibilityLabel="Loading" colorClassName="accent-accent" />
    </View>
  );
}
