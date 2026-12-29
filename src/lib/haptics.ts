import * as Haptics from "expo-haptics";

// Haptics are best-effort: a device without them just stays quiet.
const run = (effect: () => Promise<void>) => {
  effect().catch(() => {});
};

/** A committed press on a primary control. */
export const tap = () =>
  run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
/** A value changed: a choice, a toggle, a segment. */
export const select = () => run(() => Haptics.selectionAsync());
export const success = () =>
  run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
/** Before a destructive confirmation. */
export const warn = () =>
  run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  );
export const fail = () =>
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
