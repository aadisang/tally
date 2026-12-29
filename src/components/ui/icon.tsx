import { SymbolView, type SFSymbol } from "expo-symbols";
import { iconSize } from "../../config/layout";
import { useColor, type ColorToken } from "../../lib/theme";

export function Icon({
  name,
  size = iconSize.md,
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
