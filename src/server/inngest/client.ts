import { sentryMiddleware } from "@inngest/middleware-sentry";
import { eventType, Inngest, staticSchema } from "inngest";

import type { AppEventData, AppEventName } from "@/lib/events/catalog";
import { ensureSentry } from "@/server/sentry";

// One client for the whole backend. Dev mode comes from INNGEST_DEV=1 in .env
// (the local Dev Server); production uses INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY.
// Sentry (same setup as the API routes) traces every function run and
// reports a function that still fails after its last retry, tagged with the
// function and event names.
ensureSentry();
export const inngest = new Inngest({
  id: "chameleon-ai",
  middleware: [sentryMiddleware()],
});

// The Record intersection satisfies Inngest's schema constraint for a generic N.
type WithEnvelope<N extends AppEventName> = AppEventData[N] & {
  installId: string;
  sentAt: string;
} & Record<string, unknown>;

/** A typed Inngest trigger for an app event from src/lib/events/catalog.ts. */
export function appEvent<N extends AppEventName>(name: N) {
  return eventType(name, { schema: staticSchema<WithEnvelope<N>>() });
}
