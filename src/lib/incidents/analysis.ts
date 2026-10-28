import {
  markAnalysisRequested,
  type IncidentDetail,
} from "@/lib/incidents/repository";

// Asks the server to analyse an incident, as the signed-in person. Sends
// metadata only (counts and flags); the evidence is uploaded in Phase 6.

export type AnalysisRequestResult = "requested" | "signed-out" | "failed";

export async function requestAnalysis(
  incident: IncidentDetail,
  getToken: () => Promise<string | null>,
): Promise<AnalysisRequestResult> {
  const token = await getToken();
  if (!token) return "signed-out";

  let response: Response;
  try {
    response = await fetch("/api/incidents/analysis", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        incidentId: incident.id,
        type: incident.type,
        videoCount: incident.media.filter((e) => e.kind === "video").length,
        photoCount: incident.media.filter((e) => e.kind === "photo").length,
        hasVoiceNote: incident.voiceNote !== null,
        hasDescription: !!incident.description,
        hasLocation: incident.location !== null,
      }),
    });
  } catch {
    return "failed";
  }

  // Includes 401: the token was just issued, so a rejection means the server
  // couldn't check it. Sending the person to sign in again wouldn't help.
  if (!response.ok) return "failed";
  await markAnalysisRequested(incident.id);
  return "requested";
}
