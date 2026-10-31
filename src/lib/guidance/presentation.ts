import type { SymbolViewProps } from "expo-symbols";
import { Linking, Platform } from "react-native";

import type {
  ActionStatus,
  ActionType,
  ClaimStatus,
  DocumentKind,
  Place,
  PlaceCategory,
} from "@/lib/guidance/model";
import { callableNumber, directionsUrlFor, placeUrlFor } from "@/lib/guidance/links";

// How guidance looks in the app: icons, and the links that hand a place to
// the device's maps or phone app. Links are built only from a provider's
// coordinates and validated numbers; the person always confirms the call
// or starts the route themselves.

export const ACTION_ICONS: Record<ActionType, SymbolViewProps["name"]> = {
  medical_care: { ios: "cross.case.fill", android: "medical_services" },
  preserve_evidence: { ios: "lock.doc.fill", android: "inventory" },
  record_details: { ios: "text.badge.plus", android: "edit_note" },
  official_report: { ios: "building.columns.fill", android: "account_balance" },
  insurance_preparation: { ios: "checkmark.shield.fill", android: "verified_user" },
  factual_statement: { ios: "doc.text.fill", android: "description" },
  timeline_summary: { ios: "clock.fill", android: "schedule" },
  complaint_draft: { ios: "envelope.fill", android: "mail" },
  contact_professional: { ios: "person.fill.questionmark", android: "support_agent" },
  contact_bank: { ios: "creditcard.fill", android: "credit_card" },
  consular_help: { ios: "globe", android: "public" },
  administrative_procedure: { ios: "doc.on.doc.fill", android: "folder_shared" },
};

export const PLACE_ICONS: Record<PlaceCategory, SymbolViewProps["name"]> = {
  hospital: { ios: "cross.fill", android: "local_hospital" },
  pharmacy: { ios: "pills.fill", android: "local_pharmacy" },
  police: { ios: "shield.lefthalf.filled", android: "local_police" },
  courthouse: { ios: "building.columns", android: "gavel" },
  local_authority: { ios: "building.2.fill", android: "location_city" },
  insurance_office: { ios: "checkmark.shield", android: "shield" },
  consulate: { ios: "flag.fill", android: "flag" },
  lawyer: { ios: "briefcase.fill", android: "work" },
  bank: { ios: "banknote.fill", android: "account_balance" },
};

export const DOCUMENT_ICONS: Record<DocumentKind, SymbolViewProps["name"]> = {
  statement: { ios: "doc.text", android: "description" },
  timeline: { ios: "clock", android: "schedule" },
  complaint: { ios: "envelope", android: "mail" },
  evidence_checklist: { ios: "checklist", android: "checklist" },
  insurance_checklist: { ios: "checklist", android: "checklist" },
};

/** Tone of a status pill. */
export function statusTone(
  status: ActionStatus,
): "done" | "active" | "waiting" | "muted" {
  if (status === "completed") return "done";
  if (status === "in_progress" || status === "ready_for_review") return "active";
  if (status === "waiting_info") return "waiting";
  return "muted";
}

export function claimTone(status: ClaimStatus): "verified" | "general" | "warning" {
  if (status === "verified") return "verified";
  if (status === "general") return "general";
  return "warning";
}

/** "1.2 km" / "350 m", in the app's locale. Rounded here: Hermes ignores
 * fraction-digit options for unit formatting. */
export function formatDistance(metres: number, locale: string) {
  const km = metres >= 1000;
  const value = km ? Math.round(metres / 100) / 10 : Math.round(metres / 10) * 10;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: km ? "kilometer" : "meter",
  }).format(value);
}

/** A travel time in the person's locale: "6 min", "1 h 20 min". */
export function formatDuration(seconds: number, locale: string) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const unit = (value: number, name: "hour" | "minute") =>
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "short" }).format(value);
  if (minutes < 60) return unit(minutes, "minute");
  const rest = minutes % 60;
  return rest ? `${unit(Math.floor(minutes / 60), "hour")} ${unit(rest, "minute")}` : unit(minutes / 60, "hour");
}

/** Directions in the device's maps app (see links.ts). */
export const directionsUrl = (place: Pick<Place, "latitude" | "longitude" | "name">) =>
  directionsUrlFor(place, Platform.OS);

/** The place itself on a map. */
export const placeUrl = (place: Place) => placeUrlFor(place, Platform.OS);

/** Opens the dialer with a validated number; the person places the call. */
export async function callPlace(phone: string) {
  if (!callableNumber(phone)) return false;
  try {
    await Linking.openURL(`tel:${phone}`);
    return true;
  } catch {
    return false;
  }
}

export async function openExternal(url: string | null) {
  if (!url || !/^https:\/\//.test(url)) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
