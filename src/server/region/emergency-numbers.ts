// The researched-numbers cache in Neon, and when it needs refreshing.
// One research per country serves every install there.

import { eq } from "drizzle-orm";

import { db } from "@/server/db/client";
import { emergencyNumbers, type EmergencyNumbersRow } from "@/server/db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Emergency numbers rarely change: check again every three months. */
const REFRESH_AFTER_MS = 90 * DAY_MS;
/** After a failed research, wait a day before trying that country again. */
const RETRY_FAILED_AFTER_MS = DAY_MS;

export function getStoredNumbers(
  country: string,
): Promise<EmergencyNumbersRow | undefined> {
  return db().query.emergencyNumbers.findFirst({
    where: eq(emergencyNumbers.countryCode, country),
  });
}

/** Usable numbers in a row: from the last successful research, if any. */
export function usableNumbers(row: EmergencyNumbersRow | undefined) {
  return row?.researchedAt && row.numbers.length > 0 ? row.numbers : null;
}

export function needsResearch(
  row: EmergencyNumbersRow | undefined,
  now = Date.now(),
): boolean {
  if (!row) return true;
  if (row.status === "failed") {
    return now - row.attemptedAt.getTime() > RETRY_FAILED_AFTER_MS;
  }
  return (
    !row.researchedAt || now - row.researchedAt.getTime() > REFRESH_AFTER_MS
  );
}

/** UTC day, for event ids: at most one research request per country per day. */
export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
