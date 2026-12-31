import { useEffect, type PropsWithChildren } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tap } from "../../lib/haptics";
import { welcome } from "../../config/layout";
import { easeOut, welcomeMotion } from "../../config/motion";
import { Text } from "../ui";

const {
  strokeDelays,
  strokeDuration,
  strikeDelay,
  strikeDuration,
  hapticAfterStrike,
  nameAfterStrike,
  nameDuration,
  nameRise,
} = welcomeMotion;
const fade = FadeIn.duration(welcomeMotion.reducedFade).reduceMotion(
  ReduceMotion.Never,
);

/**
 * One stroke drawn from its start to its end. The fill slides into a mask of
 * its final shape, so both ends stay round and nothing scales from zero.
 */
function Stroke({
  delay,
  duration,
  horizontal = false,
  className,
  style,
}: {
  delay: number;
  duration: number;
  horizontal?: boolean;
  className: string;
  style: ViewStyle;
}) {
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    progress.set(
      withDelay(delay, withTiming(1, { duration, easing: easeOut })),
    );
  }, [delay, duration, progress]);
  const fill = useAnimatedStyle(() => {
    const offset = `${(progress.get() - 1) * 100}%` as const;
    return {
      transform: [horizontal ? { translateX: offset } : { translateY: offset }],
    };
  });
  return (
    <View className="absolute overflow-hidden rounded-full" style={style}>
      <Animated.View
        className={`flex-1 rounded-full ${className}`}
        style={fill}
      />
    </View>
  );
}

/** The tally mark, counted out: four strokes, then the strike. */
function TallyMark({ size = welcome.markSize }: { size?: number }) {
  const stroke = size * welcome.strokeRatio;
  const length = size * welcome.lengthRatio;
  const still = useReducedMotion();
  useEffect(() => {
    const landed = setTimeout(tap, strikeDelay + hapticAfterStrike);
    return () => clearTimeout(landed);
  }, []);
  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Tally mark"
      entering={still ? fade : undefined}
      style={{ width: length, height: size }}
    >
      {strokeDelays.map((delay, index) => (
        <Stroke
          key={delay}
          delay={delay}
          duration={strokeDuration}
          className="bg-foreground"
          style={{
            bottom: 0,
            left:
              (length - size) / 2 +
              (index * (size - stroke)) / (strokeDelays.length - 1),
            width: stroke,
            height: size,
          }}
        />
      ))}
      <Stroke
        horizontal
        delay={strikeDelay}
        duration={strikeDuration}
        className="bg-brand"
        style={{
          left: 0,
          top: size * welcome.strikeTopRatio - stroke / 2,
          width: length,
          height: stroke,
          transform: [{ rotate: welcome.strikeAngle }],
        }}
      />
    </Animated.View>
  );
}

/** The name settles under the mark once the strike has landed. */
function Wordmark() {
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    progress.set(
      withDelay(
        strikeDelay + nameAfterStrike,
        withTiming(1, { duration: nameDuration, easing: easeOut }),
      ),
    );
  }, [progress]);
  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * nameRise }],
  }));
  return (
    <Animated.View style={style}>
      <Text
        accessibilityRole="header"
        className="text-[44px] leading-[50px] font-bold tracking-tight text-foreground"
      >
        Tally
      </Text>
    </Animated.View>
  );
}

/** The mark and the name; authentication and its error states stay in SignIn. */
export function WelcomeScreen({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-1 bg-background"
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom + welcome.paddingBottom,
      }}
    >
      <View className="flex-1 items-center justify-center gap-10">
        <TallyMark />
        <Wordmark />
      </View>
      {/* The only action is ready at once: it never waits for the intro. */}
      <View className="w-full max-w-[420px] gap-4 self-center px-6">
        {children}
      </View>
    </View>
  );
}
