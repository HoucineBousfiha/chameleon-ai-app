import { authenticate } from "@/server/auth";
import { ipCountryHeader } from "@/server/analysis/region";
import { respond, serviceDeps } from "@/server/incidents/live";
import { prepareSubmission } from "@/server/incidents/service";
import { withSentry } from "@/server/sentry";

// "Analyze with AI", step 1 of 3 (src/lib/incidents/submission.ts): a
// signed-in person sends an incident's metadata and evidence list. Answers
// with a signed, private ImageKit upload for each file not stored yet.
// Safe to repeat: the incident and its evidence are keyed by the phone's ids.

export const POST = withSentry(
  "/api/incidents/analysis",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    return respond(
      await prepareSubmission(
        serviceDeps(),
        auth.userId,
        ipCountryHeader(request.headers),
        body,
      ),
    );
  },
);
