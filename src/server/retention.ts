import { lt } from "drizzle-orm";

import type { Database } from "@/server/billing/store";
import { db } from "@/server/db/client";
import {
  billingEvents,
  installRegions,
  notifications,
  rateLimits,
} from "@/server/db/schema";

// How long server records that would otherwise grow forever are kept
// (Law 09-08: no longer than needed), stated in the Privacy Policy. A daily
// Inngest job deletes what's older. Everything else lives as long as the
// incident or the account it belongs to, and goes with it.

const DAY_MS = 24 * 60 * 60 * 1000;

export const RETENTION_DAYS = {
  /** The notification inbox: only the 100 newest are listed anyway. */
  notifications: 180,
  /**
   * RevenueCat webhook deliveries: each is applied once (credits and plan
   * are in the ledger and the account); kept a while to trace a dispute.
   */
  billingEvents: 180,
  /** Which country an install was in: since it was last detected. */
  installRegions: 400,
  /** Rate-limit counters: a window is useless once it has passed. */
  rateLimits: 2,
} as const;

export type RetentionResult = Record<keyof typeof RETENTION_DAYS, number>;

export async function sweepRetention(
  database: Database = db() as unknown as Database,
  now: Date = new Date(),
): Promise<RetentionResult> {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
  const count = async (query: Promise<unknown[]>) => (await query).length;
  return {
    notifications: await count(
      database
        .delete(notifications)
        .where(lt(notifications.createdAt, before(RETENTION_DAYS.notifications)))
        .returning({ id: notifications.id }),
    ),
    billingEvents: await count(
      database
        .delete(billingEvents)
        .where(lt(billingEvents.createdAt, before(RETENTION_DAYS.billingEvents)))
        .returning({ id: billingEvents.id }),
    ),
    installRegions: await count(
      database
        .delete(installRegions)
        .where(lt(installRegions.detectedAt, before(RETENTION_DAYS.installRegions)))
        .returning({ id: installRegions.installId }),
    ),
    rateLimits: await count(
      database
        .delete(rateLimits)
        .where(lt(rateLimits.windowStart, before(RETENTION_DAYS.rateLimits)))
        .returning({ key: rateLimits.key }),
    ),
  };
}
