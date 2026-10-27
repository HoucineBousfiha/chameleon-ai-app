import { Linking } from "react-native";

import { EMERGENCY_NUMBERS, type EmergencyService } from "@/lib/emergency";
import type { EmergencyScreen } from "@/lib/events/catalog";
import { track } from "@/lib/events/track";

/**
 * Opens the phone's dialer on the service's number. The event is queued
 * first but never awaited: nothing may delay an emergency call.
 * Returns false if this device can't place calls (e.g. a tablet without SIM).
 */
export async function callEmergency(
  service: EmergencyService,
  screen: EmergencyScreen,
) {
  track("app/emergency.call-started", { service, screen });
  try {
    await Linking.openURL(`tel:${EMERGENCY_NUMBERS[service]}`);
    return true;
  } catch {
    return false;
  }
}
