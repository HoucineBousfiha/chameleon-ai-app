import { normalizeText } from "@/lib/guidance/safety";
import type { IncidentType } from "@/lib/incidents/model";
import type { ServerIncidentStatus } from "@/lib/reports/model";

// Searching and filtering the Incidents list, on the device. No React
// Native imports here (tested in Node).

/** Where an incident stands, from the device and (when known) the server. */
export type IncidentState = "draft" | "waiting" | "ready" | "failed" | "sent";

export const STATE_FILTERS = [
  "all",
  "draft",
  "waiting",
  "ready",
  "failed",
] as const;
export type StateFilter = (typeof STATE_FILTERS)[number];

export const PERIODS = ["any", "week", "month"] as const;
export type Period = (typeof PERIODS)[number];

export type Order = "newest" | "oldest";

export type IncidentFilters = {
  query: string;
  state: StateFilter;
  type: IncidentType | null;
  period: Period;
  order: Order;
};

export const NO_FILTERS: IncidentFilters = {
  query: "",
  state: "all",
  type: null,
  period: "any",
  order: "newest",
};

export const isFiltered = (f: IncidentFilters) =>
  f.query.trim() !== "" ||
  f.state !== "all" ||
  f.type !== null ||
  f.period !== "any";

type Item = {
  id: string;
  type: IncidentType | null;
  description: string | null;
  city: string | null;
  occurredAt: string;
  analysisRequestedAt: string | null;
};

export function incidentState(
  item: Pick<Item, "id" | "analysisRequestedAt">,
  server: Record<string, ServerIncidentStatus> | null,
  waiting: ReadonlySet<string>,
): IncidentState {
  // Queued on this device (offline, or waiting for Wi-Fi).
  if (waiting.has(item.id)) return "waiting";
  if (!item.analysisRequestedAt) return "draft";
  const status = server?.[item.id];
  if (status === "ready") return "ready";
  if (status === "failed") return "failed";
  if (status === "uploading" || status === "queued" || status === "processing")
    return "waiting";
  // Sent, but the server's answer isn't known (offline, signed out).
  return "sent";
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Case, accents and punctuation don't matter: "rond point" finds "Rond-Point". */
const searchable = (text: string) =>
  normalizeText(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function filterIncidents<T extends Item>(
  items: T[],
  filters: IncidentFilters,
  context: {
    server: Record<string, ServerIncidentStatus> | null;
    waiting: ReadonlySet<string>;
    /** The type's name in the app language, so it can be searched. */
    typeLabel: (type: IncidentType) => string;
    now: Date;
  },
): T[] {
  const q = searchable(filters.query);
  const since =
    filters.period === "week"
      ? context.now.getTime() - 7 * DAY_MS
      : filters.period === "month"
        ? context.now.getTime() - 30 * DAY_MS
        : null;
  const matches = items.filter((item) => {
    if (filters.type && item.type !== filters.type) return false;
    if (since !== null && Date.parse(item.occurredAt) < since) return false;
    if (filters.state !== "all") {
      const state = incidentState(item, context.server, context.waiting);
      if (state !== filters.state) return false;
    }
    if (q) {
      const text = searchable(
        [
          item.description,
          item.city,
          item.type ? context.typeLabel(item.type) : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!text.includes(q)) return false;
    }
    return true;
  });
  const sign = filters.order === "newest" ? -1 : 1;
  return matches.sort(
    (a, b) => sign * (Date.parse(a.occurredAt) - Date.parse(b.occurredAt)),
  );
}
