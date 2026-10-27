import { isIncidentType } from "@/lib/incidents/model";
import { authenticate } from "@/server/auth";
import type { AnalysisRequestedPayload } from "@/server/inngest/analysis-events";
import { inngest } from "@/server/inngest/client";
import { Sentry, withSentry } from "@/server/sentry";

// "Analyze with AI": a signed-in person asks for an incident to be analysed.
// Requires a valid Clerk session. Queues one Inngest event per person and
// incident (asking twice is harmless). Upload and the AI pipeline (PLAN.md
// Phases 6–8) attach to this event.

const ID = /^[0-9a-f-]{36}$/i;
const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 500;

export const POST = withSentry(
  "/api/incidents/analysis",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const { incidentId, type, videoCount, photoCount } = body;
    if (
      typeof incidentId !== "string" ||
      !ID.test(incidentId) ||
      (type !== null && !isIncidentType(type)) ||
      !isCount(videoCount) ||
      !isCount(photoCount) ||
      typeof body.hasVoiceNote !== "boolean" ||
      typeof body.hasDescription !== "boolean" ||
      typeof body.hasLocation !== "boolean"
    ) {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    if (videoCount + photoCount === 0 && !body.hasVoiceNote) {
      return Response.json({ error: "No evidence" }, { status: 422 });
    }

    const data: AnalysisRequestedPayload = {
      userId: auth.userId,
      incidentId,
      type,
      videoCount,
      photoCount,
      hasVoiceNote: body.hasVoiceNote,
      hasDescription: body.hasDescription,
      hasLocation: body.hasLocation,
    };
    try {
      await inngest.send({
        // One request per person and incident, however often it's sent.
        id: `analysis-request-${auth.userId}-${incidentId}`,
        name: "incident/analysis.requested",
        data,
      });
    } catch (error) {
      Sentry.captureException(error, { tags: { route: "analysis" } });
      return Response.json({ error: "Unavailable" }, { status: 503 });
    }

    return Response.json({ status: "requested" }, { status: 202 });
  },
);
