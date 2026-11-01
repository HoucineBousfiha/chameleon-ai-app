import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";

import type { AppLanguage } from "@/i18n/languages";
import { apiFetch } from "@/lib/api";
import { listCustody } from "@/lib/custody/device";
import { customEntries } from "@/lib/emergency-custom";
import { getIncident, listIncidents } from "@/lib/incidents/repository";
import { currentEmergencyInfo } from "@/lib/region/detect";

// "Download my data" (Settings → Privacy & security): one readable JSON
// file with what this device holds (incidents, their places, evidence
// details, the device's chain of custody, emergency numbers) and, when
// signed in, what the account holds on the server (reports, next steps,
// documents...). Photos, videos and voice notes aren't in it: they're
// large and encrypted ("Save a copy" on each incident saves them). Keys
// are never exported.

export type ExportResult = { kind: "ready"; file: File } | { kind: "failed" };

async function serverData(getToken: () => Promise<string | null>) {
  const token = await getToken();
  if (!token) return null;
  const response = await apiFetch(
    "/api/account/export",
    { headers: { Authorization: `Bearer ${token}` } },
    60_000,
  );
  if (!response.ok) throw new Error(`export ${response.status}`);
  return (await response.json()) as unknown;
}

export async function exportMyData(
  getToken: () => Promise<string | null>,
  language: AppLanguage,
): Promise<ExportResult> {
  try {
    const summaries = await listIncidents();
    const incidents = [];
    for (const summary of summaries) {
      const incident = await getIncident(summary.id);
      if (!incident) continue;
      const evidence = [
        ...incident.media,
        ...(incident.voiceNote ? [incident.voiceNote] : []),
      ];
      incidents.push({
        id: incident.id,
        type: incident.type,
        description: incident.description,
        occurredAt: incident.occurredAt,
        occurredAtSource: incident.occurredAtSource,
        location: incident.location,
        sentForAnalysisAt: incident.analysisRequestedAt,
        evidence: evidence.map((e) => ({
          id: e.id,
          kind: e.kind,
          mime: e.mime,
          sizeBytes: e.sizeBytes,
          durationMs: e.durationMs,
          capturedAt: e.capturedAt,
          sha256: e.sha256,
          encrypted: e.encryption != null,
        })),
        chainOfCustody: await listCustody(incident.id),
      });
    }
    const { country } = currentEmergencyInfo();
    const data = {
      exportedAt: new Date().toISOString(),
      app: {
        name: "Chameleon AI",
        version: Constants.expoConfig?.version ?? null,
        language,
      },
      note: "Photos, videos and voice notes are not included: they are encrypted. Use “Save a copy” on an incident to save them.",
      device: {
        incidents,
        emergencyNumbers: { country, ownList: customEntries(country) },
      },
      // Signed out: what this device holds only.
      account: await serverData(getToken),
    };
    const day = new Date().toISOString().slice(0, 10);
    const file = new File(Paths.cache, `chameleon-ai-my-data-${day}.json`);
    if (file.exists) file.delete();
    file.write(JSON.stringify(data, null, 2));
    return { kind: "ready", file };
  } catch {
    return { kind: "failed" };
  }
}

/** The system share sheet: save to Files, AirDrop, email it to oneself. */
export async function shareExport(file: File, dialogTitle: string) {
  const sharing = await import("expo-sharing");
  await sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    UTI: "public.json",
    dialogTitle,
  });
}
