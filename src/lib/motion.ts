import { Easing } from "react-native-reanimated";

/** Strong ease-out for anything arriving: most of the travel happens early. */
export const easeOut = Easing.bezier(0.19, 1, 0.22, 1);
/** Gentle ease-out for press feedback, which is felt more than seen. */
export const easeOutQuad = Easing.bezier(0.25, 0.46, 0.45, 0.94);
/** One press duration, in and out, so a quick tap retargets smoothly. */
export const pressDuration = 150;
