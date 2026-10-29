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

/** The outcome, and for a queued run its version (to wait for it on screen). */
export type AnalysisRequestOutcome = {
  result: AnalysisRequestResult;
  version: number | null;
};

/**
 * Where a request is, for the analysing screen. Uploads come first (all of
 * them), then the server checks each stored file, then the analysis is
 * queued.
 */
export type AnalysisProgress = {
  phase: "preparing" | "uploading" | "verifying" | "starting";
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

function manifest(
  incident: IncidentDetail,
  language: AppLanguage,
): SubmissionRequest {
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
        onProgress: ({ bytesSent, totalBytes }) => {
          // Typed as numbers, but iOS delivers BigInts: mixing them with a
          // number throws, so convert first.
          const sent = Number(bytesSent);
          const total = Number(totalBytes);
          onBytes(total > 0 ? (sent / total) * evidence.sizeBytes : 0);
        },
      });
      if (result.status >= 200 && result.status < 300) {
        const fileId = (JSON.parse(result.body) as { fileId?: unknown }).fileId;
        if (typeof fileId === "string") return fileId;
      }
      lastError = new Error(`Upload failed (${result.status})`);
      // A rejected token or file won't succeed on retry.
      if (result.status >= 400 && result.status < 500 && result.status !== 429)
        break;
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
): Promise<AnalysisRequestOutcome> {
  const outcome = (
    result: AnalysisRequestResult,
    version: number | null = null,
  ) => ({
    result,
    version,
  });
  let version: number | null = null;
  try {
    onProgress?.({
      phase: "preparing",
      filesDone: 0,
      filesTotal: 0,
      fraction: 0,
    });
    const prepared = await api(
      getToken,
      "/api/incidents/analysis",
      manifest(incident, language),
    );
    // Includes 401: the token was just issued, so a rejection means the
    // server couldn't check it. Sending the person to sign in wouldn't help.
    if (!prepared.ok) return outcome("failed");
    const { uploads } = (await prepared.json()) as SubmissionResponse;

    const byId = new Map(
      [
        ...incident.media,
        ...(incident.voiceNote ? [incident.voiceNote] : []),
      ].map((e) => [e.id, e]),
    );
    const totalBytes = uploads.reduce(
      (sum, u) => sum + (byId.get(u.evidenceId)?.sizeBytes ?? 0),
      0,
    );
    let doneBytes = 0;
    const report = (
      phase: AnalysisProgress["phase"],
      filesDone: number,
      current = 0,
    ) =>
      onProgress?.({
        phase,
        filesDone,
        filesTotal: uploads.length,
        fraction:
          totalBytes > 0 ? Math.min(1, (doneBytes + current) / totalBytes) : 1,
      });

    // A file already uploaded by an earlier attempt isn't sent again: the
    // server only signs uploads for files it doesn't have.
    const stored: { evidenceId: string; fileId: string }[] = [];
    for (const [i, ticket] of uploads.entries()) {
      const evidence = byId.get(ticket.evidenceId);
      if (!evidence) return outcome("failed");
      report("uploading", i);
      const fileId = await upload(evidence, ticket, (sent) =>
        report("uploading", i, sent),
      );
      doneBytes += evidence.sizeBytes;
      stored.push({ evidenceId: evidence.id, fileId });
    }

    for (const [i, file] of stored.entries()) {
      report("verifying", i);
      const confirmed = await api(
        getToken,
        `/api/incidents/${incident.id}/uploads`,
        file,
      );
      if (!confirmed.ok) return outcome("failed");
    }

    report("starting", stored.length);
    const started = await api(
      getToken,
      `/api/incidents/${incident.id}/analyze`,
      {},
    );
    if (started.status !== 202) return outcome("failed");
    const queued = (await started.json().catch(() => null)) as {
      version?: unknown;
    } | null;
    version = typeof queued?.version === "number" ? queued.version : null;
  } catch (error) {
    if (error instanceof SignedOut) return outcome("signed-out");
    return outcome("failed");
  }
  if (!incident.analysisRequestedAt) await markAnalysisRequested(incident.id);
  return outcome("requested", version);
}
