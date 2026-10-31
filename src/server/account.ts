import { and, eq, isNull, lt, or } from "drizzle-orm";

import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { clerk } from "@/server/clerk";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

// What the server knows about a person's account beyond Clerk's session:
// their verified email address, their email preferences, and the
// disclaimer they accepted.

/** The person's verified address: our synced users row, else Clerk. */
export async function accountEmail(userId: string): Promise<string | null> {
  const [row] = await db()
    .select({ email: users.email, verified: users.emailVerified })
    .from(users)
    .where(eq(users.clerkUserId, userId));
  if (row?.email && row.verified) return row.email.toLowerCase();
  try {
    const user = await clerk().users.getUser(userId);
    const primary = user.primaryEmailAddress;
    return primary?.verification?.status === "verified"
      ? primary.emailAddress.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

/** Whether "report ready" emails are on (on for an account not synced yet). */
export async function readyEmailsEnabled(userId: string): Promise<boolean> {
  const [row] = await db()
    .select({ on: users.readyEmails })
    .from(users)
    .where(eq(users.clerkUserId, userId));
  return row?.on ?? true;
}

/** Saves the preference; false if the account isn't synced yet. */
export async function setReadyEmails(userId: string, on: boolean): Promise<boolean> {
  const rows = await db()
    .update(users)
    .set({ readyEmails: on })
    .where(eq(users.clerkUserId, userId))
    .returning({ id: users.clerkUserId });
  return rows.length > 0;
}

export type DisclaimerAcceptance = { version: number; acceptedAt: Date };

/** Allowed clock difference between the device and the server. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const EARLIEST = Date.parse("2025-01-01T00:00:00.000Z");

/**
 * A disclaimer acceptance as the app sends it, or null: a version that
 * exists, at a time that isn't in the future.
 */
export function parseDisclaimerAcceptance(
  body: unknown,
  now: Date = new Date(),
): DisclaimerAcceptance | null {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const { version, acceptedAt } = b;
  if (
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 1 ||
    version > DISCLAIMER_VERSION ||
    typeof acceptedAt !== "string"
  ) {
    return null;
  }
  const at = Date.parse(acceptedAt);
  if (Number.isNaN(at) || at < EARLIEST || at > now.getTime() + CLOCK_SKEW_MS) return null;
  return { version, acceptedAt: new Date(at) };
}

/**
 * Keeps the newest acceptance: an older version never replaces a newer
 * one. False if the account isn't synced yet.
 */
export async function recordDisclaimerAcceptance(
  userId: string,
  acceptance: DisclaimerAcceptance,
): Promise<boolean> {
  const [row] = await db()
    .select({ id: users.clerkUserId })
    .from(users)
    .where(eq(users.clerkUserId, userId));
  if (!row) return false;
  await db()
    .update(users)
    .set({
      disclaimerVersion: acceptance.version,
      disclaimerAcceptedAt: acceptance.acceptedAt,
    })
    .where(
      and(
        eq(users.clerkUserId, userId),
        or(isNull(users.disclaimerVersion), lt(users.disclaimerVersion, acceptance.version)),
      ),
    );
  return true;
}
