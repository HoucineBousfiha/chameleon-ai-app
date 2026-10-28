import { Linking } from "react-native";

import type { EmergencyEntry } from "@/lib/emergency";
import type { EmergencyScreen } from "@/lib/events/catalog";
import { track } from "@/lib/events/track";

/**
 * Opens the phone's dialer on the number. The event is queued first but
 * never awaited: nothing may delay an emergency call.
 * Returns false if this device can't place calls (e.g. a tablet without SIM).
 */
export async function callEmergency(
  entry: EmergencyEntry,
  country: string | null,
  screen: EmergencyScreen,
) {
  track("app/emergency.call-started", {
    service: entry.kind === "service" ? entry.label : "contact",
    number: entry.kind === "service" ? entry.number : null,
    country,
    screen,
  });
  try {
    await Linking.openURL(`tel:${entry.number}`);
    return true;
  } catch {
    return false;
  }
}
