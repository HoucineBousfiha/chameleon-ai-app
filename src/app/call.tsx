import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AppState, View } from "react-native";

import { callEmergency } from "@/lib/emergency-call";
import { FIRST_ENTRY_ID } from "@/lib/fast-access/links";
import { currentEmergencyInfo } from "@/lib/region/detect";
import { showToast } from "@/lib/toast";

/** Once the app is in front: the dialer can't open from the background. */
function whenActive(run: () => void) {
  if (AppState.currentState === "active") {
    run();
    return () => {};
  }
  const sub = AppState.addEventListener("change", (state) => {
    if (state !== "active") return;
    sub.remove();
    run();
  });
  return () => sub.remove();
}

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

// chameleonaiapp://call?id=… from a widget, control, tile or quick action
// (src/lib/fast-access/links.ts). Calls one entry of the person's own list,
// or the first number of the strip, then gets out of the way. Works during
// onboarding too: an emergency number is never behind a setup step.
export default function CallRoute() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const requested = id || FIRST_ENTRY_ID;
    // One call per link, even if the screen renders again.
    if (handled.current === requested) return;
    handled.current = requested;

    return whenActive(() => {
      const { country, entries, strip } = currentEmergencyInfo();
      const entry =
        requested === FIRST_ENTRY_ID
          ? strip[0]
          : entries.find((e) => e.id === requested);
      leave();
      if (!entry) {
        // Removed from the list since the widget last refreshed.
        showToast(t("fastAccess.numberGone"), "info");
        return;
      }
      void callEmergency(entry, country, "shortcut").then((opened) => {
        if (!opened) {
          Alert.alert(
            t("emergency.cannotCallTitle"),
            t("emergency.cannotCallBody", { number: entry.number }),
          );
        }
      });
    });
  }, [id, t]);

  // Transparent: whatever was on screen stays visible behind the dialer.
  return <View className="flex-1" />;
}
