// Emergency numbers by country (PLAN.md: the permanent emergency strip).
// Shared by the app and the server, so no React Native imports here.
//
// Where the numbers come from, in order:
// 1. REVIEWED_EMERGENCY_NUMBERS: checked by the team, used as-is everywhere
//    (works offline, never replaced by a web search).
// 2. Any other country: researched once by the server (two independent web
//    searches that must agree, see src/server/region/), cached in Neon and
//    on the phone.
// 3. Nothing known yet: 112, which mobile phones route to the local
//    emergency service on GSM networks almost everywhere.
// Any of these can be replaced by the person's own list for that country
// (Settings → Emergency numbers, src/lib/emergency-custom.ts).

/** What a number is for, as researched or reviewed. */
export const EMERGENCY_SERVICES = [
  "general",
  "police",
  "gendarmerie",
  "ambulance",
  "fire",
  "medical",
] as const;
/**
 * What the web research may return. "medical" (a medical-regulation line
 * such as Morocco's SAMU, beside the ambulance number) is only ever set in
 * a reviewed list.
 */
export const RESEARCHED_SERVICES = EMERGENCY_SERVICES.filter(
  (s) => s !== "medical",
);
export type EmergencyService = (typeof EMERGENCY_SERVICES)[number];

export type EmergencyNumber = { service: EmergencyService; number: string };

/** Short dialable codes only: 15, 112, 091, 10111… */
export const EMERGENCY_NUMBER_PATTERN = /^[0-9]{2,6}$/;

export const REVIEWED_EMERGENCY_NUMBERS: Readonly<
  Record<string, readonly EmergencyNumber[]>
> = {
  // Checked against the French embassy in Morocco's emergency page
  // (ma.diplomatie.gouv.fr/fr/urgence, 2026-11-01): police 19 (or 112),
  // gendarmerie 177, Protection civile (fire and ambulance) 15, SAMU 141.
  // No official source gives 150, which earlier lists had for fire.
  MA: [
    { service: "police", number: "19" },
    { service: "gendarmerie", number: "177" },
    { service: "ambulance", number: "15" },
    { service: "fire", number: "15" },
    { service: "medical", number: "141" },
  ],
};

export const FALLBACK_EMERGENCY_NUMBERS: readonly EmergencyNumber[] = [
  { service: "general", number: "112" },
];

/**
 * What a service entry is called. One number can serve several services
 * (911 for everything, 119 for ambulance and fire): it gets one entry.
 */
export const EMERGENCY_LABELS = [
  "police",
  "gendarmerie",
  "ambulance",
  "rescue",
  "medical",
  "fire",
  "general",
] as const;
export type EmergencyLabel = (typeof EMERGENCY_LABELS)[number];

/**
 * One line of the person's emergency numbers: a service (translated label)
 * or a personal contact (their own name, e.g. "Mom"). The first
 * STRIP_SIZE entries are the strip on Home and Record.
 */
export type EmergencyEntry =
  | { id: string; kind: "service"; label: EmergencyLabel; number: string }
  | { id: string; kind: "contact"; name: string; number: string };

/** The strip has room for four buttons. */
export const STRIP_SIZE = 4;
/** How many numbers one country's list can hold. */
export const MAX_ENTRIES = 12;
export const MAX_CONTACT_NAME = 24;

/** What people may type and save: digits, optionally a leading +. */
const PHONE_NUMBER_PATTERN = /^\+?[0-9]{2,15}$/;

/** "+212 6-12.34 (56)" → "+212612343456", or null if it isn't a number. */
export function normalizePhoneNumber(input: string): string | null {
  const compact = input.replace(/[\s\-.()/]/g, "");
  return PHONE_NUMBER_PATTERN.test(compact) ? compact : null;
}

function labelFor(services: Set<EmergencyService>): EmergencyLabel {
  if (services.size === 1) return [...services][0];
  if (services.has("general") || services.size > 2) return "general";
  if (services.has("police") && services.has("gendarmerie")) return "police";
  if (services.has("ambulance") && services.has("fire")) return "rescue";
  return "general";
}

/**
 * The official numbers as entries: one per distinct number, in a fixed
 * order. Ids are stable, so a default entry keeps its id once edited.
 */
export function defaultEntries(
  numbers: readonly EmergencyNumber[],
): EmergencyEntry[] {
  const services = new Map<string, Set<EmergencyService>>();
  for (const { service, number } of numbers) {
    const set = services.get(number) ?? new Set<EmergencyService>();
    set.add(service);
    services.set(number, set);
  }
  return [...services]
    .map(([number, set]) => {
      const label = labelFor(set);
      return {
        id: `default-${label}-${number}`,
        kind: "service" as const,
        label,
        number,
      };
    })
    .sort(
      (a, b) =>
        EMERGENCY_LABELS.indexOf(a.label) - EMERGENCY_LABELS.indexOf(b.label),
    );
}

/** The first service number (for "if you're in danger, call …"). */
export function primaryServiceEntry(
  entries: readonly EmergencyEntry[],
): Extract<EmergencyEntry, { kind: "service" }> {
  return (
    entries.find((e) => e.kind === "service") ??
    (defaultEntries(FALLBACK_EMERGENCY_NUMBERS)[0] as Extract<
      EmergencyEntry,
      { kind: "service" }
    >)
  );
}

/** Validates entries read back from storage. */
export function parseEmergencyEntries(input: unknown): EmergencyEntry[] | null {
  if (!Array.isArray(input) || input.length > MAX_ENTRIES) return null;
  const entries: EmergencyEntry[] = [];
  const ids = new Set<string>();
  for (const item of input) {
    if (typeof item !== "object" || item === null) return null;
    const { id, kind, label, name, number } = item as Record<string, unknown>;
    if (typeof id !== "string" || !id || ids.has(id)) return null;
    if (typeof number !== "string" || !normalizePhoneNumber(number)) {
      return null;
    }
    ids.add(id);
    if (
      kind === "service" &&
      EMERGENCY_LABELS.includes(label as EmergencyLabel)
    ) {
      entries.push({ id, kind, label: label as EmergencyLabel, number });
    } else if (
      kind === "contact" &&
      typeof name === "string" &&
      name.trim().length > 0 &&
      name.length <= MAX_CONTACT_NAME
    ) {
      entries.push({ id, kind, name, number });
    } else {
      return null;
    }
  }
  return entries;
}

/** Validates numbers from outside (server answer, cached JSON). */
export function parseEmergencyNumbers(
  input: unknown,
): EmergencyNumber[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 10) {
    return null;
  }
  const valid = input.every(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      EMERGENCY_SERVICES.includes(item.service) &&
      typeof item.number === "string" &&
      EMERGENCY_NUMBER_PATTERN.test(item.number),
  );
  return valid
    ? input.map(({ service, number }) => ({ service, number }))
    : null;
}
