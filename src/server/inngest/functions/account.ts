// Deleting an account, end to end. Each step is retried on failure and is
// safe to repeat: an account already gone in Clerk, or a row already gone in
// Neon, counts as done. Clerk then also sends user.deleted, which the users
// sync handles idempotently.
// Phase 6/9 add steps here for uploaded evidence (ImageKit) and incidents.

import { isClerkAPIResponseError } from "@clerk/backend/errors";
import { eq } from "drizzle-orm";

import { accountDeletionRequested } from "@/server/inngest/account-events";
import { inngest } from "@/server/inngest/client";
import { clerk } from "@/server/clerk";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

export const deleteAccount = inngest.createFunction(
  {
    id: "account-delete",
    name: "Account: delete",
    triggers: accountDeletionRequested,
    idempotency: "event.data.userId",
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step, logger }) => {
    const { userId } = event.data;

    // Database first: our data goes even if Clerk is briefly unreachable.
    const rowsDeleted = await step.run("delete-database-user", async () => {
      const rows = await db()
        .delete(users)
        .where(eq(users.clerkUserId, userId))
        .returning({ clerkUserId: users.clerkUserId });
      return rows.length;
    });

    const clerkResult = await step.run("delete-clerk-user", async () => {
      try {
        await clerk().users.deleteUser(userId);
        return "deleted" as const;
      } catch (error) {
        if (isClerkAPIResponseError(error) && error.status === 404) {
          return "already-deleted" as const;
        }
        throw error; // retried by Inngest
      }
    });

    logger.info("Account deleted", { userId, rowsDeleted, clerk: clerkResult });
    return { userId, rowsDeleted, clerk: clerkResult };
  },
);

export const accountFunctions = [deleteAccount];
