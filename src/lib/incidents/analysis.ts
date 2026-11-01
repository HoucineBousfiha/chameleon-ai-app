import { File, UploadType } from "expo-file-system";

import type { AppLanguage } from "@/i18n/languages";
import { apiFetch } from "@/lib/api";
import type {
  CostChanged,
  DailyLimit,
  PaymentRequired,
} from "@/lib/billing/model";
import {
  encryptLegacyEvidence,
  getIncident,
  listIncidents,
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
import { recordCustody } from "@/lib/custody/device";
import {
  inputsOf,
  parseInputs,
  type AnalysisInputs,
} from "@/lib/incidents/analysis-inputs";
import { currentConnection } from "@/lib/network";
import { preferences } from "@/lib/storage";
import { wifiOnlyVideo } from "@/lib/upload-preferences";
import { ENCRYPTION_SCHEME, toBase64 } from "@/lib/vault/format";
import { dataKeyOf } from "@/lib/vault/vault";

// "Analyze with AI": sends one incident for analysis, as the signed-in
// person (flow in src/lib/incidents/submission.ts). Only this incident is
// uploaded; other drafts stay on the phone. What's uploaded is the
// encrypted file the device stores: storage can't read it. Starting the
// analysis releases each file's data key for that run only. The phone
// keeps every original. Safe to run again after a failure: files already
// stored are skipped.

/**
 * queued: no connection (or no Wi-Fi for a video); it's sent later.
 * payment-required: no free analysis or credits left (the server said so).
 * cost-changed: it would cost more than the person was shown.
 * daily-limit: the account reached the day's AI ceiling; open again later.
 */
export type AnalysisRequestResult =
  | "requested"
  | "queued"
  | "signed-out"
  | "failed"
  | "payment-required"
  | "cost-changed"
  | "daily-limit";

/** The outcome, and for a queued run its version (to wait for it on screen). */
export type AnalysisRequestOutcome = {
  result: AnalysisRequestResult;
  version: number | null;
  /** With payment-required: why, and when credits come back. */
  payment?: PaymentRequired;
  /** With cost-changed: what it costs now. */
  cost?: number;
  /** With daily-limit: seconds until AI features open again. */
  retryAfterS?: number;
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
/**
 * An upload with no progress for this long is stopped and tried again:
 * a stalled connection would otherwise leave "Uploading" on screen forever.
 * Also covers the wait for the storage's answer once every byte is sent.
 */
const UPLOAD_STALL_MS = 45_000;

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
  return apiFetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  }, 30_000);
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
    occurredAtSource: incident.occurredAtSource,
    // The city only: coordinates and the street address stay on the phone.
    city: incident.location?.city ?? null,
    language,
    regionHints: regionHints(),
    evidence: evidence.map((e) => {
      if (
        e.encryption !== ENCRYPTION_SCHEME ||
        !e.keyId ||
        !e.wrappedKey ||
        !e.cipherSha256 ||
        e.cipherSize == null
      ) {
        throw new Error("Evidence not encrypted");
      }
      return {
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
        origin: e.origin,
        encryption: e.encryption,
        cipherSha256: e.cipherSha256,
        cipherSize: e.cipherSize,
        keyId: e.keyId,
        wrappedKey: e.wrappedKey,
      };
    }),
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
    const abort = new AbortController();
    let stall: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(stall);
      stall = setTimeout(() => abort.abort(), UPLOAD_STALL_MS);
    };
    try {
      // The stored file is already encrypted: it's sent as it is.
      const size = evidence.cipherSize ?? evidence.sizeBytes;
      watch();
      const result = await new File(evidence.uri).upload(ticket.url, {
        uploadType: UploadType.MULTIPART,
        fieldName: "file",
        mimeType: "application/octet-stream",
        parameters: ticket.fields,
        // In the app's own session (iOS defaults to a background one, whose
        // answer can fail to come back to a running app): the person waits
        // on this screen, and a lost answer is retried, never waited on.
        sessionType: "foreground",
        signal: abort.signal,
        onProgress: ({ bytesSent, totalBytes }) => {
          watch();
          // Typed as numbers, but iOS delivers BigInts: mixing them with a
          // number throws, so convert first.
          const sent = Number(bytesSent);
          const total = Number(totalBytes);
          onBytes(total > 0 ? (sent / total) * size : 0);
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
    } finally {
      clearTimeout(stall);
    }
  }
  throw lastError;
}

/**
 * Makes the server's copy of an incident match this device: encrypted
 * files only, each uploaded once and checked. Returns the incident as
 * sent, or null if the server refused something. Throws SignedOut.
 */
async function syncIncident(
  draft: IncidentDetail,
  getToken: GetToken,
  language: AppLanguage,
  onProgress?: (progress: AnalysisProgress) => void,
): Promise<IncidentDetail | null> {
  let incident = draft;
  // Anything saved before encryption is encrypted first (usually done at
  // launch already): only encrypted files leave the device.
  if (
    [...draft.media, ...(draft.voiceNote ? [draft.voiceNote] : [])].some(
      (e) => e.encryption !== ENCRYPTION_SCHEME,
    )
  ) {
    await encryptLegacyEvidence();
    incident = (await getIncident(draft.id)) ?? draft;
  }
  const prepared = await api(
    getToken,
    "/api/incidents/analysis",
    manifest(incident, language),
  );
  // Includes 401: the token was just issued, so a rejection means the
  // server couldn't check it. Sending the person to sign in wouldn't help.
  if (!prepared.ok) return null;
  const { uploads } = (await prepared.json()) as SubmissionResponse;

  const byId = new Map(
    [
      ...incident.media,
      ...(incident.voiceNote ? [incident.voiceNote] : []),
    ].map((e) => [e.id, e]),
  );
  const sizeOf = (e: Evidence | undefined) =>
    e ? (e.cipherSize ?? e.sizeBytes) : 0;
  const totalBytes = uploads.reduce(
    (sum, u) => sum + sizeOf(byId.get(u.evidenceId)),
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
    if (!evidence) return null;
    report("uploading", i);
    const fileId = await upload(evidence, ticket, (sent) =>
      report("uploading", i, sent),
    );
    doneBytes += sizeOf(evidence);
    stored.push({ evidenceId: evidence.id, fileId });
  }

  for (const [i, file] of stored.entries()) {
    report("verifying", i);
    const confirmed = await api(
      getToken,
      `/api/incidents/${incident.id}/uploads`,
      file,
    );
    if (!confirmed.ok) return null;
    const evidence = byId.get(file.evidenceId);
    await recordCustody(incident.id, file.evidenceId, "uploaded", {
      cipherSha256: evidence?.cipherSha256 ?? null,
      cipherSize: evidence?.cipherSize ?? null,
      encrypted: true,
    });
  }
  report("starting", stored.length);
  return incident;
}

export async function requestAnalysis(
  draft: IncidentDetail,
  getToken: GetToken,
  language: AppLanguage,
  onProgress?: (progress: AnalysisProgress) => void,
  /** Credits the person was shown; the server never charges more. */
  expectedCost: number | null = null,
): Promise<AnalysisRequestOutcome> {
  const outcome = (
    result: AnalysisRequestResult,
    version: number | null = null,
  ) => ({
    result,
    version,
  });
  let version: number | null = null;
  let incident = draft;
  try {
    onProgress?.({
      phase: "preparing",
      filesDone: 0,
      filesTotal: 0,
      fraction: 0,
    });
    const synced = await syncIncident(draft, getToken, language, onProgress);
    if (!synced) return outcome("failed");
    incident = synced;

    // Each file's own key, for this run only (the server seals it, uses it
    // to read the file for the AI, and deletes it when the run ends).
    const keys = await Promise.all(
      [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])].map(
        async (e) => {
          const key = await dataKeyOf(e);
          const encoded = toBase64(key);
          key.fill(0);
          return { evidenceId: e.id, key: encoded };
        },
      ),
    );
    const started = await api(
      getToken,
      `/api/incidents/${incident.id}/analyze`,
      { keys, ...(expectedCost !== null && { expectedCost }) },
    );
    // Not paid for: the evidence stays stored, nothing was charged.
    if (started.status === 402) {
      const payment = (await started.json().catch(() => null)) as PaymentRequired | null;
      return payment?.error === "payment_required"
        ? { result: "payment-required", version: null, payment }
        : outcome("failed");
    }
    if (started.status === 409) {
      const changed = (await started.json().catch(() => null)) as CostChanged | null;
      if (changed?.error === "cost_changed") {
        return { result: "cost-changed", version: null, cost: changed.cost };
      }
    }
    if (started.status === 429) {
      const limit = (await started.json().catch(() => null)) as DailyLimit | null;
      if (limit?.error === "daily_limit") {
        return { result: "daily-limit", version: null, retryAfterS: limit.retryAfterS };
      }
    }
    if (started.status !== 202) return outcome("failed");
    const queued = (await started.json().catch(() => null)) as {
      version?: unknown;
    } | null;
    version = typeof queued?.version === "number" ? queued.version : null;
    await recordCustody(incident.id, null, "analysis_requested", {
      version,
      files: keys.length,
      keysReleasedForThisRunOnly: true,
    });
  } catch (error) {
    if (error instanceof SignedOut) return outcome("signed-out");
    return outcome("failed");
  }
  if (!incident.analysisRequestedAt) await markAnalysisRequested(incident.id);
  // What this run is based on: "Update report" appears only when it changes.
  preferences.set(`${SENT_INPUTS}:${incident.id}`, JSON.stringify(inputsOf(incident)));
  return outcome("requested", version);
}

const SENT_INPUTS = "analysis.sentInputs";

/** What the last analysis sent from this device was based on, if known. */
export function sentInputs(incidentId: string): AnalysisInputs | null {
  return parseInputs(preferences.get(`${SENT_INPUTS}:${incidentId}`));
}

const SECURED_FLAG = "vault.serverCopiesEncrypted.v1";

/**
 * Once per account on this device: incidents sent before encryption are
 * sent again, so the server replaces any readable copy it still holds with
 * the encrypted one (and deletes the readable file). No analysis is run.
 * Incidents that fail are retried at the next launch.
 */
export async function secureServerCopies(
  getToken: GetToken,
  userId: string,
  language: AppLanguage,
): Promise<number> {
  const flag = `${SECURED_FLAG}:${userId}`;
  if (preferences.get(flag)) return 0;
  let secured = 0;
  let complete = true;
  const connection = await currentConnection();
  if (!connection.online) return 0;
  for (const summary of await listIncidents()) {
    if (!summary.analysisRequestedAt) continue;
    const incident = await getIncident(summary.id);
    if (!incident) continue;
    // "Wi-Fi only for video": an incident with a video waits for Wi-Fi.
    if (
      wifiOnlyVideo() &&
      connection.type === "cellular" &&
      incident.media.some((m) => m.kind === "video")
    ) {
      complete = false;
      continue;
    }
    try {
      if (await syncIncident(incident, getToken, language)) secured++;
      else complete = false;
    } catch (error) {
      if (error instanceof SignedOut) return secured;
      complete = false;
    }
  }
  if (complete) preferences.set(flag, new Date().toISOString());
  return secured;
}
