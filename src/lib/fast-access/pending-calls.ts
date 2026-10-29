// Emergency calls made from a widget, control or tile without opening the
// app (iOS 18+ widgets and controls, Android widgets and tiles). The native
// side writes each one down; the app reports them here, as the same events
// as a call from inside the app, the next time it runs.

import { AppState } from "react-native";

import { consumePendingCalls } from "../../../modules/fast-access";

import {
  EMERGENCY_LABELS,
  normalizePhoneNumber,
  type EmergencyLabel,
} from "@/lib/emergency";
import { track } from "@/lib/events/track";
import { parseSource } from "@/lib/fast-access/links";

const isService = (v: unknown): v is EmergencyLabel =>
  EMERGENCY_LABELS.includes(v as EmergencyLabel);

function reportPendingCalls() {
  for (const call of consumePendingCalls()) {
    const service = isService(call.service) ? call.service : "contact";
    const country =
      typeof call.country === "string" && /^[A-Z]{2}$/.test(call.country)
        ? call.country
        : null;
    const source = parseSource(call.source);
    if (source) track("app/fast-access.opened", { source, action: "call" });
    // A personal contact's number never leaves the phone.
    const number =
      service === "contact" ? null : normalizePhoneNumber(call.number);
    if (service !== "contact" && !number) continue;
    track("app/emergency.call-started", {
      service,
      number,
      country,
      screen: "shortcut",
    });
  }
}

let started = false;

/** At launch and whenever the app comes back to the front. */
export function startPendingCallReports() {
  if (started) return;
  started = true;
  reportPendingCalls();
  AppState.addEventListener("change", (state) => {
    if (state === "active") reportPendingCalls();
  });
}
