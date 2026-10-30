import type {
  AnalysisPatch,
  IncidentStore,
  StoredEvidence,
  StoredIncident,
  StoredPushToken,
  StoredReport,
} from "@/server/incidents/store";
import type { CustodyEntry } from "@/lib/custody/model";
import type { KeyBackup } from "@/lib/vault/keyring";

// The incident store in memory, for tests. Same contract as drizzle-store.ts
// (unique report per version, atomic analysis start, latest-version guard).

export type MemoryStore = IncidentStore & {
  incidents: Map<string, StoredIncident>;
  evidence: Map<string, StoredEvidence>;
  analyses: Map<
    string,
    AnalysisPatch & { version: number; incidentId: string }
  >;
  reports: Map<string, StoredReport & { incidentId: string }>;
  grants: Map<string, { sealedKey: string; expiresAt: string; incidentId: string; version: number }>;
  backups: Map<string, KeyBackup>;
  custody: CustodyEntry[];
  pushTokens: Map<string, StoredPushToken>;
  emails: {
    userId: string;
    incidentId: string;
    toSelf: boolean;
    recipientDomain: string;
    createdAt: string;
  }[];
};

const RUNNING = new Set(["queued", "processing"]);
const key = (incidentId: string, version: number) => `${incidentId}:${version}`;
const clone = <T>(value: T): T => structuredClone(value);

export function memoryStore(): MemoryStore {
  const incidents = new Map<string, StoredIncident>();
  const evidence = new Map<string, StoredEvidence>();
  const analyses = new Map<
    string,
    AnalysisPatch & { version: number; incidentId: string }
  >();
  const reports = new Map<string, StoredReport & { incidentId: string }>();

  const emails: MemoryStore["emails"] = [];
  const grants: MemoryStore["grants"] = new Map();
  const backups: MemoryStore["backups"] = new Map();
  const custody: CustodyEntry[] = [];
  const pushTokens = new Map<string, StoredPushToken>();
  const store: MemoryStore = {
    incidents,
    evidence,
    analyses,
    reports,
    emails,
    grants,
    backups,
    custody,
    pushTokens,

    async savePushToken(t) {
      pushTokens.set(t.token, clone(t));
    },
    async deletePushToken(token, userId) {
      const t = pushTokens.get(token);
      if (t && (!userId || t.userId === userId)) pushTokens.delete(token);
    },
    async deletePushTokens(tokens) {
      tokens.forEach((t) => pushTokens.delete(t));
    },
    async listPushTokens(userId) {
      return [...pushTokens.values()].filter((t) => t.userId === userId).map(clone);
    },
    async markPushSent() {},

    async lastCustody(incidentId) {
      const mine = custody.filter((e) => e.incidentId === incidentId);
      const last = mine.sort((a, b) => b.seq - a.seq)[0];
      return last ? { seq: last.seq, hash: last.hash } : null;
    },
    async insertCustody(entry) {
      if (custody.some((e) => e.incidentId === entry.incidentId && e.seq === entry.seq)) {
        return false;
      }
      custody.push(clone(entry));
      return true;
    },
    async listCustody(incidentId) {
      return custody
        .filter((e) => e.incidentId === incidentId)
        .sort((a, b) => a.seq - b.seq)
        .map(clone);
    },

    async saveKeyGrants(items) {
      for (const g of items) {
        grants.set(`${g.incidentId}:${g.version}:${g.evidenceId}`, {
          sealedKey: g.sealedKey,
          expiresAt: g.expiresAt,
          incidentId: g.incidentId,
          version: g.version,
        });
      }
    },
    async getKeyGrant(incidentId, version, evidenceId, now) {
      const g = grants.get(`${incidentId}:${version}:${evidenceId}`);
      return g && g.expiresAt >= now ? g.sealedKey : null;
    },
    async deleteKeyGrants(scope) {
      let n = 0;
      for (const [key, g] of grants) {
        const match =
          "expiredBefore" in scope
            ? g.expiresAt < scope.expiredBefore
            : g.incidentId === scope.incidentId &&
              (scope.version === undefined || g.version === scope.version);
        if (match) {
          grants.delete(key);
          n++;
        }
      }
      return n;
    },
    async clearGeminiFiles(ids) {
      for (const id of ids) {
        const row = evidence.get(id);
        if (row) row.gemini = null;
      }
    },
    async getKeyBackup(userId) {
      const b = backups.get(userId);
      return b ? clone(b) : null;
    },
    async saveKeyBackup(userId, backup) {
      backups.set(userId, clone(backup));
    },
    async deleteKeyBackup(userId) {
      backups.delete(userId);
    },

    async countReportEmails(userId, sinceIso) {
      return emails.filter(
        (e) => e.userId === userId && e.createdAt >= sinceIso,
      ).length;
    },
    async recordReportEmail(row) {
      emails.push(clone(row));
    },

    async getIncident(id) {
      const row = incidents.get(id);
      return row ? clone(row) : null;
    },
    async listIncidents(userId) {
      return [...incidents.values()]
        .filter((i) => i.userId === userId && i.status !== "deleting")
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .map(clone);
    },
    async createIncident(incident) {
      if (!incidents.has(incident.id)) {
        incidents.set(incident.id, {
          ...clone(incident),
          analysisVersion: 0,
          failure: null,
          statusChangedAt: new Date().toISOString(),
        });
      }
      return clone(incidents.get(incident.id)!);
    },
    async updateIncidentDetails(id, details) {
      const row = incidents.get(id);
      if (row) Object.assign(row, clone(details));
    },
    async listEvidence(incidentId) {
      return [...evidence.values()]
        .filter((e) => e.incidentId === incidentId)
        .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
        .map(clone);
    },
    async addEvidence(items) {
      for (const item of items) {
        if (evidence.has(item.id)) continue;
        evidence.set(item.id, {
          ...clone(item),
          uploadStatus: "pending",
          imagekitFileId: null,
          imagekitPath: null,
          gemini: null,
        });
      }
    },
    async removeEvidence(ids) {
      ids.forEach((id) => evidence.delete(id));
    },
    async markEvidenceVerified(id, fileId, path) {
      const row = evidence.get(id);
      if (row)
        Object.assign(row, {
          uploadStatus: "verified",
          imagekitFileId: fileId,
          imagekitPath: path,
        });
    },
    async cacheGeminiFile(id, file) {
      const row = evidence.get(id);
      if (row) row.gemini = clone(file);
    },
    async beginAnalysis(incidentId, staleBefore, now) {
      const row = incidents.get(incidentId);
      if (!row || row.status === "deleting") return null;
      if (RUNNING.has(row.status) && row.statusChangedAt >= staleBefore)
        return null;
      row.analysisVersion += 1;
      row.status = "queued";
      row.failure = null;
      row.statusChangedAt = now;
      for (const a of analyses.values()) {
        if (
          a.incidentId === incidentId &&
          a.version < row.analysisVersion &&
          RUNNING.has(a.status ?? "")
        ) {
          a.status = "failed";
          a.failure = "stalled";
        }
      }
      analyses.set(key(incidentId, row.analysisVersion), {
        incidentId,
        version: row.analysisVersion,
        status: "queued",
      });
      return row.analysisVersion;
    },
    async setStatus(incidentId, version, status, failure, now) {
      const row = incidents.get(incidentId);
      if (!row || row.analysisVersion !== version || row.status === "deleting")
        return;
      Object.assign(row, { status, failure, statusChangedAt: now });
    },
    async getAnalysisStatus(incidentId, version) {
      return analyses.get(key(incidentId, version))?.status ?? null;
    },
    async updateAnalysis(incidentId, version, patch) {
      const k = key(incidentId, version);
      analyses.set(k, {
        ...(analyses.get(k) ?? { incidentId, version, status: "processing" }),
        ...clone(patch),
      });
    },
    async saveReport(incidentId, version, _language, content) {
      const k = key(incidentId, version);
      if (reports.has(k)) return false;
      reports.set(k, {
        incidentId,
        version,
        content: clone(content),
        answers: [],
      });
      return true;
    },
    async latestReport(incidentId) {
      const latest = [...reports.values()]
        .filter((r) => r.incidentId === incidentId)
        .sort((a, b) => b.version - a.version)[0];
      return latest
        ? {
            version: latest.version,
            content: clone(latest.content),
            answers: clone(latest.answers),
          }
        : null;
    },
    async saveAnswers(incidentId, version, answers) {
      const row = reports.get(key(incidentId, version));
      if (row) row.answers = clone(answers);
    },
    async markDeleting(incidentId, now) {
      const row = incidents.get(incidentId);
      if (row) Object.assign(row, { status: "deleting", statusChangedAt: now });
    },
    async geminiFiles(scope) {
      const ids = new Set(
        [...incidents.values()]
          .filter((i) =>
            "incidentId" in scope
              ? i.id === scope.incidentId
              : i.userId === scope.userId,
          )
          .map((i) => i.id),
      );
      return [...evidence.values()]
        .filter((e) => ids.has(e.incidentId) && e.gemini)
        .map((e) => e.gemini!.name);
    },
    async deleteIncidents(scope) {
      let count = 0;
      for (const i of [...incidents.values()]) {
        if (
          "incidentId" in scope
            ? i.id !== scope.incidentId
            : i.userId !== scope.userId
        )
          continue;
        incidents.delete(i.id);
        count++;
        for (const e of [...evidence.values()])
          if (e.incidentId === i.id) evidence.delete(e.id);
        for (const [k, a] of [...analyses])
          if (a.incidentId === i.id) analyses.delete(k);
        for (const [k, r] of [...reports])
          if (r.incidentId === i.id) reports.delete(k);
      }
      return count;
    },
  };
  return store;
}
