import {
  enableAppSwitcherProtectionAsync,
  usePreventScreenCapture,
} from "expo-screen-capture";
import { Platform } from "react-native";

import { Sentry } from "@/lib/sentry";

// What the app switcher (and, on Android, screenshots) can show.
//
// iOS: a blur covers the app whenever it is not in focus, so the switcher's
// snapshot never shows content (even incident titles in the lists are
// private). Screenshots stay allowed.
// Android: the only system mechanism is FLAG_SECURE, which blanks the recents
// preview and also blocks screenshots, so it is used only while evidence is
// on screen (see useEvidenceScreenPrivacy).

const BLUR_INTENSITY = 0.9;

/** Once at startup (root layout). */
export function protectAppSwitcher() {
  if (Platform.OS !== "ios") return;
  enableAppSwitcherProtectionAsync(BLUR_INTENSITY).catch((error) =>
    Sentry.captureException(error, { tags: { feature: "app-switcher" } }),
  );
}

const noop = () => undefined;

/** Mounted while evidence is visible: Android hides it from recents and screenshots. */
export const useEvidenceScreenPrivacy: () => void =
  Platform.OS === "android" ? () => usePreventScreenCapture("evidence") : noop;
