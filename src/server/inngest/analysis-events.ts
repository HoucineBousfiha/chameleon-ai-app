import { eventType, staticSchema } from "inngest";

// Sent by the incident API routes once the person's session is verified.
// The user id comes from the verified token, never from the request body.

export type AnalysisRequestedPayload = {
  userId: string;
  incidentId: string;
  /** Analysis version (1 for the first report, then one per update). */
  version: number;
  /** `<incident id>:v<version>`: the run's idempotency key. */
  runKey: string;
};

export const analysisRequested = eventType("incident/analysis.requested", {
  schema: staticSchema<AnalysisRequestedPayload>(),
});

/** The person deleted an incident: remove the server copy everywhere. */
export const incidentDeletionRequested = eventType(
  "incident/deletion.requested",
  { schema: staticSchema<{ userId: string; incidentId: string }>() },
);
