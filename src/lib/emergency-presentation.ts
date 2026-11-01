import type { TFunction } from "i18next";
import type { SymbolViewProps } from "expo-symbols";

import type { EmergencyEntry, EmergencyLabel } from "@/lib/emergency";

export const EMERGENCY_LABEL_KEYS = {
  general: "emergency.general",
  police: "emergency.police",
  gendarmerie: "emergency.gendarmerie",
  ambulance: "emergency.ambulance",
  rescue: "emergency.rescue",
  medical: "emergency.medical",
  fire: "emergency.fire",
} as const satisfies Record<EmergencyLabel, string>;

export const EMERGENCY_ICONS: Record<
  EmergencyLabel | "contact",
  SymbolViewProps["name"]
> = {
  general: { ios: "sos", android: "sos" },
  police: { ios: "shield.lefthalf.filled", android: "local_police" },
  gendarmerie: { ios: "shield.fill", android: "shield" },
  ambulance: { ios: "cross.case.fill", android: "ambulance" },
  rescue: { ios: "cross.case.fill", android: "medical_services" },
  medical: { ios: "stethoscope", android: "emergency" },
  fire: { ios: "flame.fill", android: "local_fire_department" },
  contact: { ios: "person.crop.circle.fill", android: "person" },
};

/** What an entry is called: the translated service, or the contact's name. */
export function entryTitle(t: TFunction, entry: EmergencyEntry): string {
  return entry.kind === "service"
    ? t(EMERGENCY_LABEL_KEYS[entry.label])
    : entry.name;
}

export function entryIcon(entry: EmergencyEntry): SymbolViewProps["name"] {
  return EMERGENCY_ICONS[entry.kind === "service" ? entry.label : "contact"];
}
