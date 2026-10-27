// The analysis pipeline's entry point. Today it records the request; the
// upload (Phase 6), the pipeline steps (Phase 7) and Gemini (Phase 8) are
// added as steps of this same function, so requests made now aren't lost.

import { analysisRequested } from "@/server/inngest/analysis-events";
import { inngest } from "@/server/inngest/client";

export const incidentAnalysisRequested = inngest.createFunction(
  {
    id: "incident-analysis-requested",
    name: "Incident: analysis requested",
    triggers: analysisRequested,
    // One run per person and incident, even if the event id differed.
    idempotency: 'event.data.userId + "-" + event.data.incidentId',
  },
  async ({ event, step, logger }) => {
    return step.run("record-request", () => {
      const { userId, incidentId, type, videoCount, photoCount } = event.data;
      logger.info("Analysis requested", {
        userId,
        incidentId,
        type,
        videoCount,
        photoCount,
        hasVoiceNote: event.data.hasVoiceNote,
        hasDescription: event.data.hasDescription,
        hasLocation: event.data.hasLocation,
      });
      return { userId, incidentId, status: "requested" as const };
    });
  },
);

export const analysisFunctions = [incidentAnalysisRequested];
