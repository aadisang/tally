import { Text as NativeText, type TextProps } from "react-native";

export const continuous = { borderCurve: "continuous" } as const;
/** Open Runde is bundled by the expo-font plugin; iOS picks the face by weight. */
export const fontFamily = "Open Runde";
export const rounded = {
  fontFamily,
  fontVariant: ["tabular-nums"],
} satisfies TextProps["style"];

/** Every label in the app: React Native's Text in the app typeface. */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[{ fontFamily }, style]} />;
}

/** Amounts use the rounded system face with fixed-width digits. */
export function Money({ style, ...props }: TextProps) {
  return <Text {...props} style={[rounded, style]} />;
}
