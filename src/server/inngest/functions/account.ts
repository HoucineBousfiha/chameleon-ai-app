// Deleting an account, end to end. Each step is retried on failure and is
// safe to repeat: an account already gone in Clerk, or a row already gone in
// Neon, counts as done. Clerk then also sends user.deleted, which the users
// sync handles idempotently.
// Incidents sent for analysis go first: their Gemini files, the person's
// ImageKit evidence folder, then the rows (evidence, analyses, reports
// cascade).

import { isClerkAPIResponseError } from "@clerk/backend/errors";
import { eq } from "drizzle-orm";

import { accountDeletionRequested } from "@/server/inngest/account-events";
import { inngest } from "@/server/inngest/client";
import { liveBillingStore } from "@/server/billing/live";
import { clerk } from "@/server/clerk";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { deleteGeminiFile } from "@/server/gemini";
import { deleteFolder } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { evidenceFolder } from "@/server/incidents/service";
import { liveNotificationStore } from "@/server/notifications/live";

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

    const geminiFiles = await step.run("list-gemini-files", () =>
      drizzleStore.geminiFiles({ userId }),
    );
    await step.run("delete-gemini-files", async () => {
      for (const name of geminiFiles) await deleteGeminiFile(name);
    });
    await step.run("delete-evidence-files", () =>
      deleteFolder(evidenceFolder(userId)),
    );
    // The sealed keyring backup and the devices' push tokens go too:
    // nothing of theirs stays, and nothing is ever sent to them again.
    await step.run("delete-key-backup", () =>
      drizzleStore.deleteKeyBackup(userId),
    );
    await step.run("delete-push-tokens", async () => {
      const tokens = await drizzleStore.listPushTokens(userId);
      await drizzleStore.deletePushTokens(tokens.map((t) => t.token));
    });
    await step.run("delete-notifications", () => liveNotificationStore.remove(userId));
    const incidentsDeleted = await step.run("delete-incidents", () =>
      drizzleStore.deleteIncidents({ userId }),
    );

    // Plan copy, credits and their history. A store subscription isn't
    // cancelled by this: the delete sheet tells the person to cancel it in
    // the App Store or Google Play.
    await step.run("delete-billing", () => liveBillingStore.deleteUser(userId));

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

    logger.info("Account deleted", {
      userId,
      rowsDeleted,
      incidentsDeleted,
      clerk: clerkResult,
    });
    return { userId, rowsDeleted, incidentsDeleted, clerk: clerkResult };
  },
);

export const accountFunctions = [deleteAccount];
