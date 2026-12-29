import { View } from "react-native";
import { avatarColors } from "../../config/colors";
import { avatarInitialRatio, avatarSize } from "../../config/layout";
import { Text } from "./text";

export function Avatar({
  name,
  seed = name,
  size = avatarSize.lg,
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
        style={{ fontSize: size * avatarInitialRatio }}
      >
        {(Array.from(name.trim())[0] ?? "?").toUpperCase()}
      </Text>
    </View>
  );
}
