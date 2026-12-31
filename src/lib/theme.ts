import { DarkTheme, DefaultTheme } from "expo-router";
import { useCSSVariable, useUniwind } from "uniwind";
import { fallbackColor } from "../config/colors";

export type ColorToken =
  | "background"
  | "surface"
  | "fill"
  | "foreground"
  | "muted"
  | "border"
  | "accent"
  | "danger"
  | "success"
  | "on-accent";

/** A token's value, for native props that cannot take a class name. */
export function useColor(token: ColorToken) {
  return String(useCSSVariable(`--color-${token}`) ?? fallbackColor);
}

/** Native navigation reads the same tokens as the className-based controls. */
export function useNavigationTheme() {
  const { theme } = useUniwind();
  const base = theme === "dark" ? DarkTheme : DefaultTheme;
  const [background, text, border, primary, notification] = useCSSVariable([
    "--color-background",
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
      // Bars share the canvas; grouped surfaces sit on top of it.
      card: String(background ?? base.colors.card),
      text: String(text ?? base.colors.text),
      border: String(border ?? base.colors.border),
      primary: String(primary ?? base.colors.primary),
      notification: String(notification ?? base.colors.notification),
    },
  };
}
