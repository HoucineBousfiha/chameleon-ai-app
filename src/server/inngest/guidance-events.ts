import { eventType, staticSchema } from "inngest";

import type { AppLanguage } from "@/i18n/languages";

// Sent by the guidance API routes once the person's session is verified.

export const guidanceRequested = eventType("incident/guidance.requested", {
  schema: staticSchema<{
    userId: string;
    incidentId: string;
    version: number;
    /** `<incident id>:g<version>`: the run's idempotency key. */
    runKey: string;
  }>(),
});

export const documentRequested = eventType("incident/document.requested", {
  schema: staticSchema<{
    userId: string;
    incidentId: string;
    kind: "statement" | "timeline" | "complaint";
    generation: number;
    language: AppLanguage;
    /** `<incident id>:<kind>:<generation>`. */
    runKey: string;
  }>(),
});
