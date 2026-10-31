// Push notifications (PLAN.md Phase 10): records it in the person's inbox
// (Settings → Notifications), sends it to their devices, then checks the delivery receipts 15 minutes later and
// deletes tokens Apple or Google rejected. When no device was reached, a
// ready (or failed) report is emailed instead. Retries go step by step; a
// person with no registered device costs one database read.

import { accountEmail, readyEmailsEnabled } from "@/server/account";
import { openLink } from "@/server/app-links";
import { sendEmail } from "@/server/email/resend";
import { serverEnv } from "@/server/env";
import { Sentry } from "@/server/sentry";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { inngest } from "@/server/inngest/client";
import { pushRequested } from "@/server/inngest/push-events";
import { liveNotificationStore } from "@/server/notifications/live";
import { expoTransport } from "@/server/push/expo";
import { emailIfUnreached } from "@/server/push/ready-email-service";
import { checkReceipts, notifyUser, type PushDeps } from "@/server/push/service";

const deps = (): PushDeps => ({
  store: drizzleStore,
  transport: expoTransport,
  now: () => new Date(),
});

export const sendPush = inngest.createFunction(
  {
    id: "push-notify",
    name: "Push: notify a person's devices",
    triggers: pushRequested,
    retries: 3,
  },
  async ({ event, step, runId }) => {
    const { userId, kind, incidentId, documentKind, exceptToken } = event.data;
    // In the inbox even when no device gets it. The event id keeps a
    // retried step from adding it twice.
    await step.run("record", () =>
      liveNotificationStore.record({
        id: event.id ?? runId,
        userId,
        kind,
        incidentId,
        documentKind,
      }),
    );
    const result = await step.run("send", () =>
      notifyUser(deps(), {
        userId,
        kind,
        target: { incidentId, documentKind },
        exceptToken,
      }),
    );
    if (Object.keys(result.receipts).length === 0) {
      const email = await step.run("email-if-unreached", () =>
        emailIfUnreached(
          {
            store: drizzleStore,
            readyEmailsEnabled,
            accountEmail,
            mailer: { send: sendEmail },
            assetsEndpoint: serverEnv("IMAGEKIT_URL_ENDPOINT"),
            openLink,
            // Development only (unset in production): all ready emails go here.
            testRecipient: process.env.EMAIL_TEST_RECIPIENT?.trim() || null,
          },
          { userId, kind, incidentId, sent: 0, idempotencyKey: `ready-email-${event.id}` },
        ),
      );
      if (email.startsWith("rejected_")) {
        Sentry.captureMessage(`Ready email refused by Resend (${email})`, {
          level: "warning",
          tags: { feature: "ready-email" },
        });
      }
      return { sent: 0, removed: result.removed, email };
    }
    // Receipts are ready after a while (Expo recommends ~15 minutes).
    await step.sleep("wait-for-receipts", "15m");
    const rejected = await step.run("check-receipts", () =>
      checkReceipts(deps(), result.receipts),
    );
    return { sent: result.sent, removed: result.removed + rejected };
  },
);

export const pushFunctions = [sendPush];
