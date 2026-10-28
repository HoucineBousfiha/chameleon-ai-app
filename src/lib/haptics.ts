import * as Haptics from "expo-haptics";

// Touch feedback for moments the person may not be looking at the screen
// (filming the scene, not the phone). Never throws, never awaited.

function quietly(promise: Promise<void>) {
  promise.catch(() => {
    // No haptics engine (simulator, some Android devices): nothing to do.
  });
}

export const haptic = {
  /** Recording started / a photo was taken. */
  start: () => quietly(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  /** Recording stopped. */
  stop: () => quietly(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Small change (zoom reset, mode switch). */
  tick: () => quietly(Haptics.selectionAsync()),
  saved: () =>
    quietly(
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    ),
  warning: () =>
    quietly(
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
    ),
  failed: () =>
    quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
