import { isAppLanguage } from "@/i18n/languages";
import {
  mediaOf,
  type CostChanged,
  type DailyLimit,
  type PaymentRequired,
} from "@/lib/billing/model";
import {
  DESCRIPTION_MAX_LENGTH,
  EVIDENCE_KINDS,
  isEvidenceOrigin,
  isIncidentType,
  isOccurredAtSource,
  type EvidenceKind,
} from "@/lib/incidents/model";
import {
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_ITEMS,
  type EvidenceManifestItem,
  type StartAnalysisResponse,
  type SubmissionRequest,
  type SubmissionResponse,
} from "@/lib/incidents/submission";
import { normalizeCountry, type RegionHints } from "@/lib/region/resolve";
import type { FollowUpAnswer, IncidentAnalysisView } from "@/lib/reports/model";
import {
  ENCRYPTED_EXTENSION,
  ENCRYPTION_SCHEME,
  encryptedSize,
  fromBase64,
} from "@/lib/vault/format";
import { incidentRegion } from "@/server/analysis/region";
import {
  chargeIdOf,
  type AuthorizeInput,
  type AuthorizeResult,
} from "@/server/billing/service";
import type { IncidentStore, StoredIncident } from "@/server/incidents/store";
import { appendCustody } from "@/server/custody/log";
import { GRANT_TTL_MS, type GrantSealer } from "@/server/vault/grants";

// The rules behind the incident API routes, apart from HTTP and storage so
// they can be tested. The caller's user id always comes from the verified
// session (src/server/auth.ts), never from the body. Anything that isn't
// the caller's answers 404, exactly like something that doesn't exist.

/** Queued or processing for longer than this: the person may restart it. */
export const STALL_AFTER_MS = 20 * 60 * 1000;
const ANSWER_MAX_LENGTH = 500;
const CITY_MAX_LENGTH = 120;

export type ServiceDeps = {
  store: IncidentStore;
  storage: {
    signUpload(
      folder: string,
      fileName: string,
    ): Promise<{ url: string; fields: Record<string, string> }>;
    fileDetails(fileId: string): Promise<{
      filePath: string;
      size: number;
      isPrivateFile: boolean;
    } | null>;
    deleteFile(fileId: string): Promise<void>;
  };
  /** Seals the data keys released for a run (src/server/vault/grants.ts). */
  grants: GrantSealer;
  /** Pays for a run before it's queued (src/server/billing/service.ts). */
  billing: {
    authorize(input: AuthorizeInput): Promise<AuthorizeResult>;
    release(chargeId: string, reason: string): Promise<void>;
  };
  queue: {
    send(event: {
      id: string;
      name: string;
      data: Record<string, unknown>;
    }): Promise<void>;
  };
  now(): Date;
};

export type ServiceResult<T> =
  | { status: 200 | 202 | 204; body: T }
  | {
      status: 400 | 402 | 404 | 409 | 422 | 429 | 503;
      body:
        | { error: string; pending?: string[] }
        | PaymentRequired
        | CostChanged
        | DailyLimit;
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/i;
const MIME = /^[a-z]+\/[a-z0-9.+-]+$/i;
const FILE_ID = /^[A-Za-z0-9_-]{8,64}$/;
const KEY_ID = /^[0-9a-f]{16}$/;
/** nonce (12) + sealed 32-byte key + tag (16), base64. */
const WRAPPED_KEY = /^[A-Za-z0-9+/]{80}$/;
/** A raw 32-byte data key, base64. */
const DATA_KEY = /^[A-Za-z0-9+/]{43}=$/;
const TIME_ZONE = /^[A-Za-z0-9_+\-/]{1,64}$/;

const notFound = { status: 404 as const, body: { error: "Not found" } };
const invalid = { status: 400 as const, body: { error: "Invalid request" } };

export const isIncidentId = (v: unknown): v is string =>
  typeof v === "string" && UUID.test(v);

const isIso = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));
const optionalCount = (v: unknown, max: number) =>
  v === null ||
  (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max);

function parseEvidence(v: unknown): EvidenceManifestItem | null {
  if (typeof v !== "object" || v === null) return null;
  const e = v as Record<string, unknown>;
  if (
    !isIncidentId(e.id) ||
    !EVIDENCE_KINDS.includes(e.kind as EvidenceKind) ||
    typeof e.mime !== "string" ||
    !MIME.test(e.mime) ||
    typeof e.sizeBytes !== "number" ||
    !Number.isInteger(e.sizeBytes) ||
    e.sizeBytes <= 0 ||
    e.sizeBytes > MAX_EVIDENCE_BYTES ||
    !optionalCount(e.durationMs, 24 * 60 * 60 * 1000) ||
    !optionalCount(e.width, 20_000) ||
    !optionalCount(e.height, 20_000) ||
    !(e.hasAudio === null || typeof e.hasAudio === "boolean") ||
    typeof e.sha256 !== "string" ||
    !SHA256.test(e.sha256) ||
    !isIso(e.capturedAt) ||
    // Only encrypted files are accepted: storage never holds a readable one.
    e.encryption !== ENCRYPTION_SCHEME ||
    typeof e.cipherSha256 !== "string" ||
    !SHA256.test(e.cipherSha256) ||
    e.cipherSize !== encryptedSize(e.sizeBytes) ||
    typeof e.keyId !== "string" ||
    !KEY_ID.test(e.keyId) ||
    typeof e.wrappedKey !== "string" ||
    !WRAPPED_KEY.test(e.wrappedKey)
  ) {
    return null;
  }
  return {
    id: e.id.toLowerCase(),
    kind: e.kind as EvidenceKind,
    mime: e.mime.toLowerCase(),
    sizeBytes: e.sizeBytes,
    durationMs: e.durationMs as number | null,
    width: e.width as number | null,
    height: e.height as number | null,
    hasAudio: e.hasAudio as boolean | null,
    sha256: e.sha256.toLowerCase(),
    capturedAt: new Date(e.capturedAt).toISOString(),
    // Apps before library imports send none: recorded in the app.
    origin: isEvidenceOrigin(e.origin) ? e.origin : "camera",
    encryption: ENCRYPTION_SCHEME,
    cipherSha256: e.cipherSha256.toLowerCase(),
    cipherSize: e.cipherSize as number,
    keyId: e.keyId,
    wrappedKey: e.wrappedKey,
  };
}

function parseHints(v: unknown): RegionHints {
  const h = (typeof v === "object" && v !== null ? v : {}) as Record<
    string,
    unknown
  >;
  return {
    manual: normalizeCountry(h.manual),
    gps: normalizeCountry(h.gps),
    timeZone:
      typeof h.timeZone === "string" && TIME_ZONE.test(h.timeZone)
        ? h.timeZone
        : null,
    locale: normalizeCountry(h.locale),
  };
}

const optionalText = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

export function parseSubmission(body: unknown): SubmissionRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (
    !isIncidentId(b.incidentId) ||
    !(b.type === null || isIncidentType(b.type)) ||
    !(b.description === null || typeof b.description === "string") ||
    !(b.city === null || typeof b.city === "string") ||
    !isIso(b.occurredAt) ||
    !isAppLanguage(b.language) ||
    !Array.isArray(b.evidence) ||
    b.evidence.length > MAX_EVIDENCE_ITEMS
  ) {
    return null;
  }
  const evidence = b.evidence.map(parseEvidence);
  if (evidence.some((e) => e === null)) return null;
  const items = evidence as EvidenceManifestItem[];
  if (new Set(items.map((e) => e.id)).size !== items.length) return null;
  if (items.filter((e) => e.kind === "voice").length > 1) return null;
  return {
    incidentId: b.incidentId.toLowerCase(),
    type: b.type,
    description: optionalText(b.description, DESCRIPTION_MAX_LENGTH),
    occurredAt: new Date(b.occurredAt).toISOString(),
    // Older builds don't send it: the time came from the evidence.
    occurredAtSource: isOccurredAtSource(b.occurredAtSource)
      ? b.occurredAtSource
      : "evidence",
    city: optionalText(b.city, CITY_MAX_LENGTH),
    language: b.language,
    regionHints: parseHints(b.regionHints),
    evidence: items,
  };
}

const EXTENSIONS: Record<string, string> = {
  "video/quicktime": "mov",
  "video/mp4": "mp4",
  "video/3gpp": "3gp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/heif": "heif",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/3gpp": "3gp",
};

export function evidenceFolder(userId: string, incidentId?: string) {
  return incidentId
    ? `/evidence/${userId}/${incidentId}`
    : `/evidence/${userId}`;
}

/** Encrypted files are stored as `<id>.chv`; older ones kept their type. */
export function evidenceFileName(
  id: string,
  mime: string,
  encrypted: boolean = true,
) {
  return encrypted
    ? `${id}.${ENCRYPTED_EXTENSION}`
    : `${id}.${EXTENSIONS[mime] ?? "bin"}`;
}

async function owned(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<StoredIncident | null> {
  if (!isIncidentId(incidentId)) return null;
  const incident = await deps.store.getIncident(incidentId.toLowerCase());
  if (
    !incident ||
    incident.userId !== userId ||
    incident.status === "deleting"
  ) {
    return null;
  }
  return incident;
}

const isRunning = (i: StoredIncident) =>
  i.status === "queued" || i.status === "processing";

/** POST /api/incidents/analysis: record the incident, sign missing uploads. */
export async function prepareSubmission(
  deps: ServiceDeps,
  userId: string,
  ipCountry: string | null,
  body: unknown,
): Promise<ServiceResult<SubmissionResponse>> {
  const input = parseSubmission(body);
  if (!input) return invalid;
  if (input.evidence.length === 0) {
    return { status: 422, body: { error: "No evidence" } };
  }
  const { store } = deps;

  let incident = await store.getIncident(input.incidentId);
  if (
    incident &&
    (incident.userId !== userId || incident.status === "deleting")
  ) {
    return notFound;
  }
  if (!incident) {
    incident = await store.createIncident({
      id: input.incidentId,
      userId,
      type: input.type,
      description: input.description,
      occurredAt: input.occurredAt,
      occurredAtSource: input.occurredAtSource ?? "evidence",
      city: input.city,
      language: input.language,
      // Decided once, here, from where the phone is; never updated after.
      region: incidentRegion(input.regionHints, ipCountry),
      status: "uploading",
    });
    // Someone else created this id at the same moment.
    if (incident.userId !== userId) return notFound;
  } else {
    // The person's own text may have been corrected since; the region stays.
    await store.updateIncidentDetails(incident.id, {
      type: input.type,
      description: input.description,
      occurredAt: input.occurredAt,
      occurredAtSource: input.occurredAtSource ?? "evidence",
      city: input.city,
      language: input.language,
    });
  }

  const existing = await store.listEvidence(incident.id);
  const manifest = new Map(input.evidence.map((e) => [e.id, e]));
  // Gone from the phone, or a different stored file (one uploaded before
  // encryption, or re-encrypted): the old copy is deleted and replaced.
  const removed = existing.filter(
    (e) =>
      !manifest.has(e.id) ||
      e.encryption !== ENCRYPTION_SCHEME ||
      e.cipherSha256 !== manifest.get(e.id)!.cipherSha256,
  );
  // Deleted on the phone: deleted here too (file first, best effort; the
  // incident folder is removed entirely when the incident is deleted).
  for (const e of removed) {
    if (e.imagekitFileId)
      await deps.storage.deleteFile(e.imagekitFileId).catch(() => {});
    await appendCustody(store, incident.id, e.id, "replaced", {
      reason: !manifest.has(e.id)
        ? "deleted_on_device"
        : e.encryption !== ENCRYPTION_SCHEME
          ? "readable_copy_replaced"
          : "re_encrypted",
      storedFileDeleted: !!e.imagekitFileId,
    });
  }
  await store.removeEvidence(removed.map((e) => e.id));
  const gone = new Set(removed.map((e) => e.id));
  const known = new Map(
    existing.filter((e) => !gone.has(e.id)).map((e) => [e.id, e]),
  );
  await store.addEvidence(
    input.evidence
      .filter((e) => !known.has(e.id))
      .map((e) => ({
        id: e.id,
        incidentId: incident.id,
        kind: e.kind,
        mime: e.mime,
        sizeBytes: e.sizeBytes,
        durationMs: e.durationMs,
        width: e.width,
        height: e.height,
        hasAudio: e.hasAudio,
        sha256Client: e.sha256,
        capturedAt: e.capturedAt,
        origin: e.origin,
        encryption: e.encryption,
        keyId: e.keyId,
        wrappedKey: e.wrappedKey,
        cipherSha256: e.cipherSha256,
        cipherSize: e.cipherSize,
      })),
  );

  for (const e of input.evidence.filter((e) => !known.has(e.id))) {
    await appendCustody(store, incident.id, e.id, "registered", {
      kind: e.kind,
      sha256: e.sha256,
      cipherSha256: e.cipherSha256,
      cipherSize: e.cipherSize,
    });
  }

  const folder = evidenceFolder(userId, incident.id);
  const uploads = await Promise.all(
    input.evidence
      .filter((e) => known.get(e.id)?.uploadStatus !== "verified")
      .map(async (e) => ({
        evidenceId: e.id,
        ...(await deps.storage.signUpload(
          folder,
          evidenceFileName(e.id, e.mime),
        )),
      })),
  );
  return {
    status: 200,
    body: { incidentId: incident.id, status: incident.status, uploads },
  };
}

/** POST /api/incidents/:id/uploads: check a file the phone uploaded. */
export async function confirmUpload(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<ServiceResult<{ evidenceId: string; status: "verified" }>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  if (
    !isIncidentId(b.evidenceId) ||
    typeof b.fileId !== "string" ||
    !FILE_ID.test(b.fileId)
  ) {
    return invalid;
  }
  const evidenceId = b.evidenceId.toLowerCase();
  const evidence = (await deps.store.listEvidence(incident.id)).find(
    (e) => e.id === evidenceId,
  );
  if (!evidence) return notFound;
  if (
    evidence.uploadStatus === "verified" &&
    evidence.imagekitFileId === b.fileId
  ) {
    return { status: 200, body: { evidenceId, status: "verified" } };
  }

  const encrypted = evidence.encryption === ENCRYPTION_SCHEME;
  const expected = `${evidenceFolder(userId, incident.id)}/${evidenceFileName(evidence.id, evidence.mime, encrypted)}`;
  const stored = await deps.storage.fileDetails(b.fileId);
  if (
    !stored ||
    !encrypted ||
    stored.filePath !== expected ||
    !stored.isPrivateFile ||
    stored.size !== evidence.cipherSize
  ) {
    await appendCustody(deps.store, incident.id, evidence.id, "upload_rejected", {
      reason: !stored
        ? "not_found"
        : !stored.isPrivateFile
          ? "not_private"
          : stored.filePath !== expected
            ? "wrong_place"
            : "wrong_size",
    });
    return { status: 422, body: { error: "Upload mismatch" } };
  }
  await deps.store.markEvidenceVerified(evidence.id, b.fileId, stored.filePath);
  await appendCustody(deps.store, incident.id, evidence.id, "upload_verified", {
    cipherSize: stored.size,
    private: true,
  });
  return { status: 200, body: { evidenceId, status: "verified" } };
}

/** The run's data keys, one per file of the incident, or null. */
function parseKeys(
  body: unknown,
  evidenceIds: string[],
): Map<string, Uint8Array> | null {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  if (!Array.isArray(b.keys) || b.keys.length !== evidenceIds.length) {
    return null;
  }
  const keys = new Map<string, Uint8Array>();
  for (const item of b.keys) {
    if (typeof item !== "object" || item === null) return null;
    const { evidenceId, key } = item as Record<string, unknown>;
    if (
      !isIncidentId(evidenceId) ||
      typeof key !== "string" ||
      !DATA_KEY.test(key)
    ) {
      return null;
    }
    keys.set(evidenceId.toLowerCase(), fromBase64(key));
  }
  return evidenceIds.every((id) => keys.has(id)) ? keys : null;
}

/** The cost the app showed for this run (credits), or null if it didn't say. */
export function parseExpectedCost(body: unknown): number | null {
  const v = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  return typeof v.expectedCost === "number" &&
    Number.isInteger(v.expectedCost) &&
    v.expectedCost >= 0 &&
    v.expectedCost <= 100
    ? v.expectedCost
    : null;
}

/**
 * POST /api/incidents/:id/analyze: queue an analysis (or say it's
 * running). 402 when it isn't paid for (no free analysis left, no
 * credits); 409 `cost_changed` when it would cost more than the app showed.
 */
export async function startAnalysis(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown = {},
): Promise<ServiceResult<StartAnalysisResponse>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const evidence = await deps.store.listEvidence(incident.id);
  if (evidence.length === 0)
    return { status: 422, body: { error: "No evidence" } };
  const pending = evidence
    .filter(
      (e) => e.uploadStatus !== "verified" || e.encryption !== ENCRYPTION_SCHEME,
    )
    .map((e) => e.id);
  if (pending.length > 0) {
    return { status: 409, body: { error: "Uploads incomplete", pending } };
  }
  // Checked before anything starts: without every key nothing can be read.
  const keys = parseKeys(
    body,
    evidence.map((e) => e.id),
  );
  if (!keys) return invalid;

  const now = deps.now();
  const running = {
    status: 202 as const,
    body: { status: incident.status, version: incident.analysisVersion },
  };
  // Already queued or processing: asking again changes nothing, costs nothing.
  if (
    isRunning(incident) &&
    now.getTime() - Date.parse(incident.statusChangedAt) <= STALL_AFTER_MS
  ) {
    return running;
  }

  // Paid for before it's queued (the free analysis, or credits), and
  // given back if it fails: src/server/billing. The first report of an
  // incident is an analysis; any later run is an update.
  const hasReport = (await deps.store.latestReport(incident.id)) !== null;
  const payFor = (version: number) =>
    deps.billing.authorize({
      userId,
      incidentId: incident.id,
      version,
      operation: hasReport ? "update" : "analysis",
      media: mediaOf(evidence),
      expectedCost: parseExpectedCost(body),
    });
  const expected = incident.analysisVersion + 1;
  let payment = await payFor(expected);
  if (payment.kind === "payment_required") return { status: 402, body: payment.body };
  if (payment.kind === "cost_changed") return { status: 409, body: payment.body };
  if (payment.kind === "daily_limit") return { status: 429, body: payment.body };

  const version = await deps.store.beginAnalysis(
    incident.id,
    new Date(now.getTime() - STALL_AFTER_MS).toISOString(),
    now.toISOString(),
  );
  if (version !== expected) {
    await deps.billing.release(payment.chargeId, "not_started");
    // Another request started it meanwhile: that one is paid for.
    if (version === null) return running;
    payment = await payFor(version);
    if (payment.kind !== "ok") {
      const at = deps.now().toISOString();
      await deps.store.updateAnalysis(incident.id, version, {
        status: "failed",
        failure: "queue_unavailable",
        completedAt: at,
      });
      await deps.store.setStatus(incident.id, version, "failed", "queue_unavailable", at);
      return payment.kind === "payment_required"
        ? { status: 402, body: payment.body }
        : payment.kind === "daily_limit"
          ? { status: 429, body: payment.body }
          : { status: 409, body: payment.body };
    }
  }

  // A stalled run this one replaces gives its credits back (the free
  // analysis already moved to this run).
  if (version > 1) {
    await deps.billing.release(chargeIdOf(incident.id, version - 1), "superseded");
  }

  // Sealed and bound to this run; never put in the queued event.
  const expiresAt = new Date(now.getTime() + GRANT_TTL_MS).toISOString();
  await deps.store.saveKeyGrants(
    await Promise.all(
      [...keys].map(async ([evidenceId, key]) => {
        const scope = { incidentId: incident.id, version, evidenceId };
        const sealedKey = await deps.grants.seal(scope, key);
        key.fill(0);
        return { ...scope, sealedKey, expiresAt };
      }),
    ),
  );
  for (const evidenceId of keys.keys()) {
    await appendCustody(deps.store, incident.id, evidenceId, "keys_granted", {
      version,
      expiresAt,
    });
  }

  try {
    await deps.queue.send({
      // One event per incident and version, however often it's sent.
      id: `analysis-${incident.id}-v${version}`,
      name: "incident/analysis.requested",
      data: {
        userId,
        incidentId: incident.id,
        version,
        runKey: `${incident.id}:v${version}`,
      },
    });
  } catch {
    const at = deps.now().toISOString();
    await deps.billing.release(payment.chargeId, "queue_unavailable");
    await deps.store.deleteKeyGrants({ incidentId: incident.id, version });
    await deps.store.updateAnalysis(incident.id, version, {
      status: "failed",
      failure: "queue_unavailable",
      completedAt: at,
    });
    await deps.store.setStatus(
      incident.id,
      version,
      "failed",
      "queue_unavailable",
      at,
    );
    return { status: 503, body: { error: "Unavailable" } };
  }
  return { status: 202, body: { status: "queued", version } };
}

/** GET /api/incidents/:id: processing state and the latest report. */
export async function getAnalysisView(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<ServiceResult<IncidentAnalysisView>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const report = await deps.store.latestReport(incident.id);
  const stalled =
    isRunning(incident) &&
    deps.now().getTime() - Date.parse(incident.statusChangedAt) >
      STALL_AFTER_MS;
  return {
    status: 200,
    body: {
      incidentId: incident.id,
      status: incident.status,
      stalled,
      failure: stalled ? "stalled" : incident.failure,
      version: incident.analysisVersion,
      language: incident.language,
      region: incident.region,
      report: report?.content ?? null,
      answers: report?.answers ?? [],
    },
  };
}

/**
 * POST /api/incidents/:id/answers: the person's answers to the latest
 * report's questions. Stored beside the report, never inside it; used by
 * the next analysis as the person's own information.
 */
export async function saveAnswers(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<ServiceResult<{ answers: FollowUpAnswer[] }>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  if (
    typeof b.version !== "number" ||
    !Array.isArray(b.answers) ||
    b.answers.length > 10
  ) {
    return invalid;
  }
  const report = await deps.store.latestReport(incident.id);
  if (!report) return notFound;
  if (report.version !== b.version) {
    return { status: 409, body: { error: "Report changed" } };
  }

  const questions = new Map(
    report.content.followUpQuestions.map((q) => [q.id, q.question]),
  );
  const previous = new Map(report.answers.map((a) => [a.questionId, a]));
  const now = deps.now().toISOString();
  const answers: FollowUpAnswer[] = [];
  for (const item of b.answers) {
    if (typeof item !== "object" || item === null) return invalid;
    const { questionId, answer } = item as Record<string, unknown>;
    if (typeof questionId !== "string" || !questions.has(questionId))
      return invalid;
    if (typeof answer !== "string") return invalid;
    const text = answer.trim().slice(0, ANSWER_MAX_LENGTH);
    // An emptied answer is removed.
    if (!text || answers.some((a) => a.questionId === questionId)) continue;
    const before = previous.get(questionId);
    answers.push({
      questionId,
      question: questions.get(questionId)!,
      answer: text,
      answeredAt: before?.answer === text ? before.answeredAt : now,
    });
  }
  await deps.store.saveAnswers(incident.id, report.version, answers);
  return { status: 200, body: { answers } };
}

/**
 * DELETE /api/incidents/:id: removes the server copy (rows, ImageKit files,
 * Gemini files) in the background. Hidden from the person at once.
 */
export async function requestIncidentDeletion(
  deps: ServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<ServiceResult<null>> {
  if (!isIncidentId(incidentId)) return invalid;
  const id = incidentId.toLowerCase();
  const incident = await deps.store.getIncident(id);
  // Never sent, or already gone: nothing to delete.
  if (!incident) return { status: 204, body: null };
  if (incident.userId !== userId) return notFound;
  await deps.store.markDeleting(id, deps.now().toISOString());
  try {
    await deps.queue.send({
      id: `incident-deletion-${id}`,
      name: "incident/deletion.requested",
      data: { userId, incidentId: id },
    });
  } catch {
    return { status: 503, body: { error: "Unavailable" } };
  }
  return { status: 202, body: null };
}
