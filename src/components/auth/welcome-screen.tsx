import { Image } from "expo-image";
import type { PropsWithChildren } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { welcome } from "../../config/layout";
import { welcomeFade } from "../../config/timing";

const { dotColumns, dotRows } = welcome;
const percent = (cell: number, cells: number) =>
  `${((cell + 0.5) * 100) / cells}%` as `${number}%`;
const dots = Array.from({ length: dotColumns * dotRows }, (_, index) => ({
  id: index,
  left: percent(index % dotColumns, dotColumns),
  top: percent(Math.floor(index / dotColumns), dotRows),
}));
const entrance = FadeIn.duration(welcomeFade).reduceMotion(ReduceMotion.System);

/** A quiet welcome canvas; authentication and its error states stay in SignIn. */
export function WelcomeScreen({ children }: PropsWithChildren) {
  const { height, width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact =
    height < welcome.compactHeight || fontScale > welcome.compactFontScale;
  const markSize = compact
    ? welcome.compactMark
    : Math.min(welcome.maxMark, width * welcome.markWidthRatio);
  return (
    <View className="flex-1 bg-background">
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="absolute inset-0 overflow-hidden"
      >
        {dots.map((dot) => (
          <View
            key={dot.id}
            className="absolute size-0.5 rounded-full bg-dot opacity-70"
            style={{ left: dot.left, top: dot.top }}
          />
        ))}
      </View>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-[480px] grow self-center px-7"
        contentContainerStyle={{
          paddingTop: insets.top + welcome.paddingTop,
          paddingBottom: insets.bottom + welcome.paddingBottom,
        }}
      >
        <Animated.View
          entering={entrance}
          className="grow items-center justify-center gap-10 py-12"
        >
          <View
            className="overflow-hidden rounded-mark border border-border bg-icon-background shadow-mark"
            style={{
              width: markSize,
              height: markSize,
              borderCurve: "continuous",
            }}
            accessible={false}
            accessibilityElementsHidden
          >
            <Image
              source={require("../../assets/images/icon.png")}
              contentFit="contain"
              style={{ width: "100%", height: "100%" }}
            />
          </View>
          {/* Refresh native text measurements when Dynamic Type changes. */}
          <View key={fontScale} className="items-center gap-2">
            <Text className="text-body text-muted">Welcome to</Text>
            <Text
              accessibilityRole="header"
              className="text-display font-semibold tracking-tight text-foreground"
            >
              Tally
            </Text>
            <Text className="mt-3 text-center text-body text-muted">
              Shared expenses.{"\n"}Clear balances.
            </Text>
          </View>
        </Animated.View>
        <View key={fontScale} className="gap-4 pt-6">
          {children}
        </View>
      </ScrollView>
    </View>
  );
}
