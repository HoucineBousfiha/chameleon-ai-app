import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

import type { ServerAction } from "@/lib/custody/model";
import { db } from "@/server/db/client";
import {
  analyses,
  evidenceAccessLog,
  evidenceItems,
  evidenceKeyGrants,
  incidents,
  keyBackups,
  pushTokens,
  reportEmails,
  reports,
  type EvidenceRow,
  type IncidentRow,
} from "@/server/db/schema";
import type {
  IncidentStore,
  StoredEvidence,
  StoredIncident,
} from "@/server/incidents/store";

// The incident store on Neon (Drizzle over HTTP). Each write is a single
// statement or idempotent, so a retried Inngest step or a repeated request
// never duplicates a row.

const date = (iso: string) => new Date(iso);

function toIncident(row: IncidentRow): StoredIncident {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    description: row.description,
    occurredAt: row.occurredAt.toISOString(),
    occurredAtSource: row.occurredAtSource,
    city: row.city,
    language: row.language,
    region: {
      country: row.regionCountry,
      source: row.regionSource,
      status: row.regionStatus,
    },
    status: row.status,
    analysisVersion: row.analysisVersion,
    failure: row.failure,
    statusChangedAt: row.statusChangedAt.toISOString(),
  };
}

function toEvidence(row: EvidenceRow): StoredEvidence {
  return {
    id: row.id,
    incidentId: row.incidentId,
    kind: row.kind,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    durationMs: row.durationMs,
    width: row.width,
    height: row.height,
    hasAudio: row.hasAudio,
    sha256Client: row.sha256Client,
    capturedAt: row.capturedAt.toISOString(),
    origin: row.origin,
    encryption: row.encryption,
    keyId: row.keyId,
    wrappedKey: row.wrappedKey,
    cipherSha256: row.cipherSha256,
    cipherSize: row.cipherSize,
    uploadStatus: row.uploadStatus,
    imagekitFileId: row.imagekitFileId,
    imagekitPath: row.imagekitPath,
    gemini:
      row.geminiFileName && row.geminiFileUri && row.geminiMimeType
        ? {
            name: row.geminiFileName,
            uri: row.geminiFileUri,
            mimeType: row.geminiMimeType,
            expiresAt: row.geminiExpiresAt?.toISOString() ?? null,
          }
        : null,
  };
}

const RUNNING = ["queued", "processing"] as const;

export const drizzleStore: IncidentStore = {
  async getIncident(id) {
    const [row] = await db()
      .select()
      .from(incidents)
      .where(eq(incidents.id, id));
    return row ? toIncident(row) : null;
  },

  async listIncidents(userId) {
    const rows = await db()
      .select()
      .from(incidents)
      .where(
        and(
          eq(incidents.userId, userId),
          notInArray(incidents.status, ["deleting"]),
        ),
      )
      .orderBy(desc(incidents.occurredAt))
      .limit(200);
    return rows.map(toIncident);
  },

  async createIncident(incident) {
    await db()
      .insert(incidents)
      .values({
        id: incident.id,
        userId: incident.userId,
        type: incident.type,
        description: incident.description,
        occurredAt: date(incident.occurredAt),
        occurredAtSource: incident.occurredAtSource,
        city: incident.city,
        language: incident.language,
        regionCountry: incident.region.country,
        regionSource: incident.region.source,
        regionStatus: incident.region.status,
        status: incident.status,
      })
      .onConflictDoNothing();
    const stored = await drizzleStore.getIncident(incident.id);
    if (!stored) throw new Error("Incident insert failed");
    return stored;
  },

  async updateIncidentDetails(id, details) {
    await db()
      .update(incidents)
      .set({
        type: details.type,
        description: details.description,
        occurredAt: date(details.occurredAt),
        occurredAtSource: details.occurredAtSource,
        city: details.city,
        language: details.language,
        updatedAt: new Date(),
      })
      .where(eq(incidents.id, id));
  },

  async listEvidence(incidentId) {
    const rows = await db()
      .select()
      .from(evidenceItems)
      .where(eq(evidenceItems.incidentId, incidentId))
      .orderBy(evidenceItems.capturedAt);
    return rows.map(toEvidence);
  },

  async addEvidence(items) {
    if (items.length === 0) return;
    await db()
      .insert(evidenceItems)
      .values(
        items.map((e) => ({
          ...e,
          capturedAt: date(e.capturedAt),
        })),
      )
      .onConflictDoNothing();
  },

  async removeEvidence(ids) {
    if (ids.length === 0) return;
    await db().delete(evidenceItems).where(inArray(evidenceItems.id, ids));
  },

  async markEvidenceVerified(id, fileId, path) {
    await db()
      .update(evidenceItems)
      .set({
        uploadStatus: "verified",
        imagekitFileId: fileId,
        imagekitPath: path,
        updatedAt: new Date(),
      })
      .where(eq(evidenceItems.id, id));
  },

  async cacheGeminiFile(id, file) {
    await db()
      .update(evidenceItems)
      .set({
        geminiFileName: file.name,
        geminiFileUri: file.uri,
        geminiMimeType: file.mimeType,
        geminiExpiresAt: file.expiresAt ? date(file.expiresAt) : null,
        updatedAt: new Date(),
      })
      .where(eq(evidenceItems.id, id));
  },

  async beginAnalysis(incidentId, staleBefore, now) {
    const [row] = await db()
      .update(incidents)
      .set({
        analysisVersion: sql`${incidents.analysisVersion} + 1`,
        status: "queued",
        failure: null,
        statusChangedAt: date(now),
        updatedAt: date(now),
      })
      .where(
        and(
          eq(incidents.id, incidentId),
          or(
            notInArray(incidents.status, [...RUNNING, "deleting"]),
            and(
              inArray(incidents.status, [...RUNNING]),
              lt(incidents.statusChangedAt, date(staleBefore)),
            ),
          ),
        ),
      )
      .returning({ version: incidents.analysisVersion });
    if (!row) return null;
    const version = row.version;
    // A run that stalled before this one is closed, not left "processing".
    await db()
      .update(analyses)
      .set({ status: "failed", failure: "stalled", updatedAt: date(now) })
      .where(
        and(
          eq(analyses.incidentId, incidentId),
          lt(analyses.version, version),
          inArray(analyses.status, [...RUNNING]),
        ),
      );
    await db()
      .insert(analyses)
      .values({
        id: `${incidentId}:${version}`,
        incidentId,
        version,
        status: "queued",
      })
      .onConflictDoNothing();
    return version;
  },

  async setStatus(incidentId, version, status, failure, now) {
    await db()
      .update(incidents)
      .set({
        status,
        failure,
        statusChangedAt: date(now),
        updatedAt: date(now),
      })
      .where(
        and(
          eq(incidents.id, incidentId),
          eq(incidents.analysisVersion, version),
          notInArray(incidents.status, ["deleting"]),
        ),
      );
  },

  async getAnalysisStatus(incidentId, version) {
    const [row] = await db()
      .select({ status: analyses.status })
      .from(analyses)
      .where(
        and(eq(analyses.incidentId, incidentId), eq(analyses.version, version)),
      );
    return row?.status ?? null;
  },

  async updateAnalysis(incidentId, version, patch) {
    const { startedAt, completedAt, ...rest } = patch;
    await db()
      .insert(analyses)
      .values({
        id: `${incidentId}:${version}`,
        incidentId,
        version,
        status: patch.status ?? "processing",
        ...rest,
        ...(startedAt ? { startedAt: date(startedAt) } : {}),
        ...(completedAt ? { completedAt: date(completedAt) } : {}),
      })
      .onConflictDoUpdate({
        target: analyses.id,
        set: {
          ...rest,
          ...(startedAt ? { startedAt: date(startedAt) } : {}),
          ...(completedAt ? { completedAt: date(completedAt) } : {}),
          updatedAt: new Date(),
        },
      });
  },

  async saveReport(incidentId, version, language, content) {
    const id = `${incidentId}:${version}`;
    const inserted = await db()
      .insert(reports)
      .values({ id, incidentId, analysisId: id, version, language, content })
      .onConflictDoNothing()
      .returning({ id: reports.id });
    return inserted.length > 0;
  },

  async latestReport(incidentId) {
    const [row] = await db()
      .select()
      .from(reports)
      .where(eq(reports.incidentId, incidentId))
      .orderBy(desc(reports.version))
      .limit(1);
    return row
      ? { version: row.version, content: row.content, answers: row.answers }
      : null;
  },

  async saveAnswers(incidentId, version, answers) {
    await db()
      .update(reports)
      .set({ answers, updatedAt: new Date() })
      .where(
        and(eq(reports.incidentId, incidentId), eq(reports.version, version)),
      );
  },

  async markDeleting(incidentId, now) {
    await db()
      .update(incidents)
      .set({
        status: "deleting",
        statusChangedAt: date(now),
        updatedAt: date(now),
      })
      .where(eq(incidents.id, incidentId));
  },

  async geminiFiles(scope) {
    const rows = await db()
      .select({ name: evidenceItems.geminiFileName })
      .from(evidenceItems)
      .innerJoin(incidents, eq(evidenceItems.incidentId, incidents.id))
      .where(
        and(
          "incidentId" in scope
            ? eq(incidents.id, scope.incidentId)
            : eq(incidents.userId, scope.userId),
          isNotNull(evidenceItems.geminiFileName),
        ),
      );
    return rows.map((r) => r.name).filter((n): n is string => n !== null);
  },

  async deleteIncidents(scope) {
    const rows = await db()
      .delete(incidents)
      .where(
        "incidentId" in scope
          ? eq(incidents.id, scope.incidentId)
          : eq(incidents.userId, scope.userId),
      )
      .returning({ id: incidents.id });
    return rows.length;
  },

  async saveKeyGrants(grants) {
    if (grants.length === 0) return;
    await db()
      .insert(evidenceKeyGrants)
      .values(
        grants.map((g) => ({
          id: `${g.incidentId}:${g.version}:${g.evidenceId}`,
          incidentId: g.incidentId,
          version: g.version,
          evidenceId: g.evidenceId,
          sealedKey: g.sealedKey,
          expiresAt: date(g.expiresAt),
        })),
      )
      .onConflictDoUpdate({
        target: evidenceKeyGrants.id,
        set: {
          sealedKey: sql`excluded.sealed_key`,
          expiresAt: sql`excluded.expires_at`,
        },
      });
  },

  async getKeyGrant(incidentId, version, evidenceId, now) {
    const [row] = await db()
      .select({ sealedKey: evidenceKeyGrants.sealedKey })
      .from(evidenceKeyGrants)
      .where(
        and(
          eq(evidenceKeyGrants.id, `${incidentId}:${version}:${evidenceId}`),
          gte(evidenceKeyGrants.expiresAt, date(now)),
        ),
      );
    return row?.sealedKey ?? null;
  },

  async deleteKeyGrants(scope) {
    const rows = await db()
      .delete(evidenceKeyGrants)
      .where(
        "expiredBefore" in scope
          ? lt(evidenceKeyGrants.expiresAt, date(scope.expiredBefore))
          : and(
              eq(evidenceKeyGrants.incidentId, scope.incidentId),
              ...(scope.version !== undefined
                ? [eq(evidenceKeyGrants.version, scope.version)]
                : []),
            ),
      )
      .returning({ id: evidenceKeyGrants.id });
    return rows.length;
  },

  async clearGeminiFiles(evidenceIds) {
    if (evidenceIds.length === 0) return;
    await db()
      .update(evidenceItems)
      .set({
        geminiFileName: null,
        geminiFileUri: null,
        geminiMimeType: null,
        geminiExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(inArray(evidenceItems.id, evidenceIds));
  },

  async lastCustody(incidentId) {
    const [row] = await db()
      .select({ seq: evidenceAccessLog.seq, hash: evidenceAccessLog.hash })
      .from(evidenceAccessLog)
      .where(eq(evidenceAccessLog.incidentId, incidentId))
      .orderBy(desc(evidenceAccessLog.seq))
      .limit(1);
    return row ?? null;
  },

  async insertCustody(entry) {
    const rows = await db()
      .insert(evidenceAccessLog)
      .values({
        id: `${entry.incidentId}:${entry.seq}`,
        incidentId: entry.incidentId,
        seq: entry.seq,
        evidenceId: entry.evidenceId,
        action: entry.action as ServerAction,
        at: date(entry.at),
        detail: entry.detail,
        prevHash: entry.prevHash,
        hash: entry.hash,
      })
      .onConflictDoNothing()
      .returning({ id: evidenceAccessLog.id });
    return rows.length > 0;
  },

  async listCustody(incidentId) {
    const rows = await db()
      .select()
      .from(evidenceAccessLog)
      .where(eq(evidenceAccessLog.incidentId, incidentId))
      .orderBy(evidenceAccessLog.seq);
    return rows.map((r) => ({
      incidentId: r.incidentId,
      seq: r.seq,
      evidenceId: r.evidenceId,
      action: r.action,
      at: r.at.toISOString(),
      detail: r.detail,
      prevHash: r.prevHash,
      hash: r.hash,
    }));
  },

  async savePushToken(t) {
    await db()
      .insert(pushTokens)
      .values({ ...t, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: {
          userId: t.userId,
          platform: t.platform,
          language: t.language,
          updatedAt: new Date(),
        },
      });
  },

  async deletePushToken(token, userId) {
    await db()
      .delete(pushTokens)
      .where(
        and(
          eq(pushTokens.token, token),
          ...(userId ? [eq(pushTokens.userId, userId)] : []),
        ),
      );
  },

  async deletePushTokens(tokens) {
    if (tokens.length === 0) return;
    await db().delete(pushTokens).where(inArray(pushTokens.token, tokens));
  },

  async listPushTokens(userId) {
    const rows = await db()
      .select()
      .from(pushTokens)
      .where(eq(pushTokens.userId, userId));
    return rows.map((r) => ({
      token: r.token,
      userId: r.userId,
      platform: r.platform,
      language: r.language,
    }));
  },

  async markPushSent(tokens, at) {
    if (tokens.length === 0) return;
    await db()
      .update(pushTokens)
      .set({ lastSentAt: date(at) })
      .where(inArray(pushTokens.token, tokens));
  },

  async getKeyBackup(userId) {
    const [row] = await db()
      .select({ backup: keyBackups.backup })
      .from(keyBackups)
      .where(eq(keyBackups.userId, userId));
    return row?.backup ?? null;
  },

  async saveKeyBackup(userId, backup) {
    await db()
      .insert(keyBackups)
      .values({ userId, backup })
      .onConflictDoUpdate({
        target: keyBackups.userId,
        set: { backup, updatedAt: new Date() },
      });
  },

  async deleteKeyBackup(userId) {
    await db().delete(keyBackups).where(eq(keyBackups.userId, userId));
  },

  async countReportEmails(userId, sinceIso) {
    const [row] = await db()
      .select({ n: count() })
      .from(reportEmails)
      .where(
        and(
          eq(reportEmails.userId, userId),
          gte(reportEmails.createdAt, date(sinceIso)),
        ),
      );
    return row?.n ?? 0;
  },

  async recordReportEmail(row) {
    await db()
      .insert(reportEmails)
      .values({ ...row, createdAt: date(row.createdAt) })
      .onConflictDoNothing();
  },
};
