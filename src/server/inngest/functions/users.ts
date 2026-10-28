// Keeps the Neon `users` table in step with Clerk.
// - Retried deliveries are dropped before they get here (the webhook uses
//   Clerk's svix-id as the Inngest event id).
// - Events for one user run one at a time (concurrency key), and an update
//   older than what's stored is ignored (clerk_updated_at guard), so
//   out-of-order deliveries can't roll data back.
// - Each step is retried by Inngest on failure (e.g. a database hiccup).

import { eq, sql } from "drizzle-orm";

import {
  clerkUserCreated,
  clerkUserDeleted,
  clerkUserUpdated,
  type ClerkUserPayload,
} from "@/server/inngest/clerk-events";
import { inngest } from "@/server/inngest/client";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

function toRow(user: ClerkUserPayload) {
  return {
    clerkUserId: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
    firstName: user.firstName,
    lastName: user.lastName,
    imageUrl: user.imageUrl,
    clerkCreatedAt: new Date(user.createdAt),
    clerkUpdatedAt: new Date(user.updatedAt),
  };
}

export const syncClerkUser = inngest.createFunction(
  {
    id: "users-sync-from-clerk",
    name: "Users: sync from Clerk",
    triggers: [clerkUserCreated, clerkUserUpdated],
    concurrency: { key: "event.data.id", limit: 1 },
  },
  async ({ event, step, logger }) => {
    const row = toRow(event.data);

    const result = await step.run("upsert-user", async () => {
      const written = await db()
        .insert(users)
        .values(row)
        .onConflictDoUpdate({
          target: users.clerkUserId,
          set: {
            email: row.email,
            emailVerified: row.emailVerified,
            firstName: row.firstName,
            lastName: row.lastName,
            imageUrl: row.imageUrl,
            clerkUpdatedAt: row.clerkUpdatedAt,
            updatedAt: sql`now()`,
          },
          // Never let an older event overwrite newer data.
          setWhere: sql`${users.clerkUpdatedAt} <= ${row.clerkUpdatedAt}`,
        })
        .returning({ clerkUserId: users.clerkUserId });
      return { written: written.length > 0 };
    });

    logger.info(
      result.written ? "User synced from Clerk" : "Stale Clerk update ignored",
      { clerkUserId: row.clerkUserId, event: event.name },
    );
    return { clerkUserId: row.clerkUserId, ...result };
  },
);

export const deleteClerkUser = inngest.createFunction(
  {
    id: "users-delete-from-clerk",
    name: "Users: delete from Clerk",
    triggers: clerkUserDeleted,
    concurrency: { key: "event.data.id", limit: 1 },
  },
  async ({ event, step, logger }) => {
    const deleted = await step.run("delete-user", async () => {
      const rows = await db()
        .delete(users)
        .where(eq(users.clerkUserId, event.data.id))
        .returning({ clerkUserId: users.clerkUserId });
      return rows.length;
    });
    // Phase 9 adds the cascade here (incidents, evidence, reports).
    logger.info("User deleted from Clerk", {
      clerkUserId: event.data.id,
      rowsDeleted: deleted,
    });
    return { clerkUserId: event.data.id, rowsDeleted: deleted };
  },
);

export const userFunctions = [syncClerkUser, deleteClerkUser];
