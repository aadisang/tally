import type { PropsWithChildren } from "react";
import { ScrollView } from "react-native";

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
