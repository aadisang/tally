import { Easing } from "react-native-reanimated";

/** Strong ease-out for anything arriving: most of the travel happens early. */
export const easeOut = Easing.bezier(0.19, 1, 0.22, 1);
/** Gentle ease-out for press feedback, which is felt more than seen. */
export const easeOutQuad = Easing.bezier(0.25, 0.46, 0.45, 0.94);
/** One press duration, in and out, so a quick tap retargets smoothly. */
export const pressDuration = 150;
/** How far a pressed control shrinks, or dims under reduced motion. */
export const pressScale = 0.03;
export const pressDim = 0.3;

/** The welcome mark: a count gathers pace, pauses, then strikes. Milliseconds. */
export const welcomeMotion = {
  strokeDelays: [0, 95, 180, 255],
  strokeDuration: 420,
  strikeDelay: 430,
  strikeDuration: 480,
  hapticAfterStrike: 110,
  nameAfterStrike: 140,
  nameDuration: 520,
  /** Points the name rises as it settles. */
  nameRise: 10,
  /** Reduced motion keeps this fade and drops the drawing. */
  reducedFade: 200,
} as const;
