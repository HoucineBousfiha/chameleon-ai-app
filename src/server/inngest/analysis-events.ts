import { eventType, staticSchema } from "inngest";

import type { IncidentType } from "@/lib/incidents/model";

// Sent by /api/incidents/analysis once the person's session is verified.
// The user id comes from the verified token, never from the request body.

export type AnalysisRequestedPayload = {
  userId: string;
  incidentId: string;
  type: IncidentType | null;
  videoCount: number;
  photoCount: number;
  hasVoiceNote: boolean;
  hasDescription: boolean;
  hasLocation: boolean;
};

export const analysisRequested = eventType("incident/analysis.requested", {
  schema: staticSchema<AnalysisRequestedPayload>(),
});
