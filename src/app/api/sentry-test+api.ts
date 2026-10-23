// TEMPORARY: Sentry setup verification. Delete after the test error shows up in Sentry.
import { withSentry } from "@/server/sentry";

export const GET = withSentry("/api/sentry-test", async () => {
  throw new Error("Sentry verification: chameleon-ai-server API error");
});
