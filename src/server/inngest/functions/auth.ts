// Sign-in and sign-out as reported by the app (anonymous install id + method).
// Account data itself arrives through the Clerk webhook (users.ts).

import { appEvent, inngest } from "@/server/inngest/client";

export const authSignedIn = inngest.createFunction(
  {
    id: "auth-signed-in",
    name: "Auth: signed in",
    triggers: appEvent("app/auth.signed-in"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, method, newAccount, sentAt } = event.data;
      logger.info("Signed in", { installId, method, newAccount, at: sentAt });
      return { installId, method, newAccount, at: sentAt };
    });
  },
);

export const authSignedOut = inngest.createFunction(
  {
    id: "auth-signed-out",
    name: "Auth: signed out",
    triggers: appEvent("app/auth.signed-out"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, sentAt } = event.data;
      logger.info("Signed out", { installId, at: sentAt });
      return { installId, at: sentAt };
    });
  },
);

export const authFunctions = [authSignedIn, authSignedOut];
