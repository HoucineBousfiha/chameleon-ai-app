import { File, UploadType } from "expo-file-system";

import type { AppLanguage } from "@/i18n/languages";
import {
  markAnalysisRequested,
  type Evidence,
  type IncidentDetail,
} from "@/lib/incidents/repository";
import type {
  SubmissionRequest,
  SubmissionResponse,
  UploadTicket,
} from "@/lib/incidents/submission";
import { regionHints } from "@/lib/region/detect";

// "Analyze with AI": sends one incident for analysis, as the signed-in
// person (flow in src/lib/incidents/submission.ts). Only this incident is
// uploaded; other drafts stay on the phone. Files go straight to private
// storage, never through our API. The phone keeps every original: nothing
// here deletes or changes local evidence. Safe to run again after a failure:
// files already stored are skipped.

export type AnalysisRequestResult = "requested" | "signed-out" | "failed";

/** Upload progress for the button: files done of total, and bytes. */
export type AnalysisProgress = {
  filesDone: number;
  filesTotal: number;
  /** 0–1 over all bytes still to upload. */
  fraction: number;
};

const UPLOAD_ATTEMPTS = 3;

type GetToken = () => Promise<string | null>;

class SignedOut extends Error {}

/** One authenticated call; a fresh token each time (uploads can be long). */
async function api(
  getToken: GetToken,
  path: string,
  body: unknown,
): Promise<Response> {
  const token = await getToken();
  if (!token) throw new SignedOut();
  return fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

function manifest(incident: IncidentDetail, language: AppLanguage): SubmissionRequest {
  const evidence: Evidence[] = [
    ...incident.media,
    ...(incident.voiceNote ? [incident.voiceNote] : []),
  ];
  return {
    incidentId: incident.id,
    type: incident.type,
    description: incident.description,
    occurredAt: incident.occurredAt,
    // The city only: coordinates and the street address stay on the phone.
    city: incident.location?.city ?? null,
    language,
    regionHints: regionHints(),
    evidence: evidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      mime: e.mime,
      sizeBytes: e.sizeBytes,
      durationMs: e.durationMs,
      width: e.width,
      height: e.height,
      hasAudio: e.hasAudio,
      sha256: e.sha256,
      capturedAt: e.capturedAt,
    })),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Uploads one file to its signed slot; returns the stored file's id. */
async function upload(
  evidence: Evidence,
  ticket: UploadTicket,
  onBytes: (sent: number) => void,
): Promise<string> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < UPLOAD_ATTEMPTS; attempt++) {
    if (attempt > 0) await wait(1500 * attempt);
    try {
      const result = await new File(evidence.uri).upload(ticket.url, {
        uploadType: UploadType.MULTIPART,
        fieldName: "file",
        mimeType: evidence.mime,
        parameters: ticket.fields,
        onProgress: ({ bytesSent, totalBytes }) =>
          onBytes(totalBytes > 0 ? (bytesSent / totalBytes) * evidence.sizeBytes : 0),
      });
      if (result.status >= 200 && result.status < 300) {
        const fileId = (JSON.parse(result.body) as { fileId?: unknown }).fileId;
        if (typeof fileId === "string") return fileId;
      }
      lastError = new Error(`Upload failed (${result.status})`);
      // A rejected token or file won't succeed on retry.
      if (result.status >= 400 && result.status < 500 && result.status !== 429) break;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function requestAnalysis(
  incident: IncidentDetail,
  getToken: GetToken,
  language: AppLanguage,
  onProgress?: (progress: AnalysisProgress) => void,
): Promise<AnalysisRequestResult> {
  try {
    const prepared = await api(getToken, "/api/incidents/analysis", manifest(incident, language));
    // Includes 401: the token was just issued, so a rejection means the
    // server couldn't check it. Sending the person to sign in wouldn't help.
    if (!prepared.ok) return "failed";
    const { uploads } = (await prepared.json()) as SubmissionResponse;

    const byId = new Map(
      [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])].map(
        (e) => [e.id, e],
      ),
    );
    const totalBytes = uploads.reduce((sum, u) => sum + (byId.get(u.evidenceId)?.sizeBytes ?? 0), 0);
    let doneBytes = 0;
    const report = (filesDone: number, current: number) =>
      onProgress?.({
        filesDone,
        filesTotal: uploads.length,
        fraction: totalBytes > 0 ? Math.min(1, (doneBytes + current) / totalBytes) : 1,
      });

    for (const [i, ticket] of uploads.entries()) {
      const evidence = byId.get(ticket.evidenceId);
      if (!evidence) return "failed";
      report(i, 0);
      const fileId = await upload(evidence, ticket, (sent) => report(i, sent));
      const confirmed = await api(getToken, `/api/incidents/${incident.id}/uploads`, {
        evidenceId: evidence.id,
        fileId,
      });
      if (!confirmed.ok) return "failed";
      doneBytes += evidence.sizeBytes;
      report(i + 1, 0);
    }

    const started = await api(getToken, `/api/incidents/${incident.id}/analyze`, {});
    if (started.status !== 202) return "failed";
  } catch (error) {
    if (error instanceof SignedOut) return "signed-out";
    return "failed";
  }
  if (!incident.analysisRequestedAt) await markAnalysisRequested(incident.id);
  return "requested";
}
