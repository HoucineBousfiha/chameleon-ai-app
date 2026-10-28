import {
  MAX_ENTRIES,
  parseEmergencyEntries,
  type EmergencyEntry,
  type EmergencyLabel,
} from "@/lib/emergency";
import { track } from "@/lib/events/track";
import { preferences } from "@/lib/storage";
import { uuid } from "@/lib/uuid";

// The person's own emergency numbers, per country, on this phone only.
// A country without a list here shows its default numbers (reviewed,
// researched or 112). The first change in a country copies those defaults
// into a list here; "Restore defaults" removes the list again.
// Events say what changed, never a personal contact's name or number.

const KEY = "emergency.custom.v1";
/** Lists are kept per country; this key holds the one for "not detected". */
export const UNKNOWN_COUNTRY = "unknown";

type Lists = Record<string, EmergencyEntry[]>;

let lists: Lists = read();
const listeners = new Set<() => void>();

function read(): Lists {
  try {
    const parsed = JSON.parse(preferences.get(KEY) ?? "{}");
    const valid: Lists = {};
    for (const [country, entries] of Object.entries(parsed ?? {})) {
      const list = parseEmergencyEntries(entries);
      if (list) valid[country] = list;
    }
    return valid;
  } catch {
    return {};
  }
}

function write(next: Lists) {
  preferences.set(KEY, JSON.stringify(next));
  lists = next;
  listeners.forEach((listener) => listener());
}

export function subscribeCustomNumbers(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The person's list for a country, or null if they never changed it. */
export function customEntries(country: string | null): EmergencyEntry[] | null {
  return lists[country ?? UNKNOWN_COUNTRY] ?? null;
}

function save(country: string | null, entries: EmergencyEntry[]) {
  write({ ...lists, [country ?? UNKNOWN_COUNTRY]: entries });
}

/** What's sent with events: the kind of entry, never a contact's details. */
function describe(entry: EmergencyEntry) {
  return {
    kind: entry.kind,
    service: entry.kind === "service" ? entry.label : null,
  };
}

/** An entry as the form produces it (no id yet). */
export type NewEntry =
  | { kind: "service"; label: EmergencyLabel; number: string }
  | { kind: "contact"; name: string; number: string };

/**
 * Adds a number at the end of the list. `current` is what the screen shows
 * (the defaults if the list was never changed). Returns false when full.
 */
export function addEntry(
  country: string | null,
  current: readonly EmergencyEntry[],
  entry: NewEntry,
): boolean {
  if (current.length >= MAX_ENTRIES) return false;
  const added = { ...entry, id: uuid() } as EmergencyEntry;
  save(country, [...current, added]);
  track("app/emergency.number-added", {
    country,
    ...describe(added),
    count: current.length + 1,
  });
  return true;
}

export function updateEntry(
  country: string | null,
  current: readonly EmergencyEntry[],
  id: string,
  entry: NewEntry,
) {
  const updated = { ...entry, id } as EmergencyEntry;
  save(
    country,
    current.map((e) => (e.id === id ? updated : e)),
  );
  track("app/emergency.number-updated", { country, ...describe(updated) });
}

export function deleteEntry(
  country: string | null,
  current: readonly EmergencyEntry[],
  id: string,
) {
  const removed = current.find((e) => e.id === id);
  // The strip must always have a number to call.
  if (!removed || current.length <= 1) return;
  save(
    country,
    current.filter((e) => e.id !== id),
  );
  track("app/emergency.number-deleted", {
    country,
    ...describe(removed),
    count: current.length - 1,
  });
}

/** Saves a new order (ids, first is the strip's first button). */
export function reorderEntries(
  country: string | null,
  current: readonly EmergencyEntry[],
  order: readonly string[],
) {
  const byId = new Map(current.map((e) => [e.id, e]));
  const next = order.map((id) => byId.get(id)).filter((e) => e !== undefined);
  // Anything the order didn't mention stays, at the end (never lost).
  for (const entry of current) if (!order.includes(entry.id)) next.push(entry);
  if (next.every((e, i) => e.id === current[i]?.id)) return;
  save(country, next);
  track("app/emergency.numbers-reordered", { country, count: next.length });
}

/** Back to the default numbers for the country. */
export function restoreDefaults(country: string | null) {
  const next = { ...lists };
  delete next[country ?? UNKNOWN_COUNTRY];
  write(next);
  track("app/emergency.numbers-restored", { country });
}
