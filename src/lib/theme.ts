import { DarkTheme, DefaultTheme } from "expo-router";
import { useCSSVariable, useUniwind } from "uniwind";

/** Native navigation reads the same tokens as the className-based controls. */
export function useNavigationTheme() {
  const { theme } = useUniwind();
  const base = theme === "dark" ? DarkTheme : DefaultTheme;
  const [background, card, text, border, primary, notification] = useCSSVariable([
    "--color-background",
    "--color-surface",
    "--color-foreground",
    "--color-border",
    "--color-accent",
    "--color-danger",
  ]);
  return {
    ...base,
    colors: {
      ...base.colors,
      background: String(background ?? base.colors.background),
      card: String(card ?? base.colors.card),
      text: String(text ?? base.colors.text),
      border: String(border ?? base.colors.border),
      primary: String(primary ?? base.colors.primary),
      notification: String(notification ?? base.colors.notification),
    },
  };
}
