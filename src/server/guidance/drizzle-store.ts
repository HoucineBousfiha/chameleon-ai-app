import { and, desc, eq, inArray, isNotNull, lt, notInArray, or, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  guidancePlans,
  guidanceProgress,
  guidanceSources,
  incidentDocuments,
  incidents,
  type GuidancePlanRow,
  type IncidentDocumentRow,
} from "@/server/db/schema";
import type {
  GuidanceStore,
  StoredDocument,
  StoredPlan,
} from "@/server/guidance/store";

// The guidance store on Neon. Like the incident store, every write is one
// statement or idempotent, so retried Inngest steps never duplicate rows.

const date = (iso: string) => new Date(iso);
const RUNNING = ["queued", "processing"] as const;

function toPlan(row: GuidancePlanRow): StoredPlan {
  return {
    version: row.version,
    reportVersion: row.reportVersion,
    language: row.language,
    jurisdiction: row.jurisdiction,
    status: row.status,
    content: row.content,
    answers: row.answers,
  };
}

function toDocument(row: IncidentDocumentRow): StoredDocument {
  return {
    kind: row.kind,
    status: row.status,
    content: row.content,
    failure: row.failure,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    generation: row.generation,
  };
}

export const drizzleGuidanceStore: GuidanceStore = {
  async planState(incidentId) {
    const [row] = await db()
      .select({
        version: incidents.guidanceVersion,
        status: incidents.guidanceStatus,
        stage: incidents.guidanceStage,
        failure: incidents.guidanceFailure,
        changedAt: incidents.guidanceStatusChangedAt,
      })
      .from(incidents)
      .where(eq(incidents.id, incidentId));
    if (!row) return null;
    return {
      version: row.version,
      status: row.status,
      stage: row.stage,
      failure: row.failure,
      statusChangedAt: row.changedAt?.toISOString() ?? null,
    };
  },

  async beginPlan(incidentId, input, staleBefore, now) {
    const [row] = await db()
      .update(incidents)
      .set({
        guidanceVersion: sql`${incidents.guidanceVersion} + 1`,
        guidanceStatus: "queued",
        guidanceStage: null,
        guidanceFailure: null,
        guidanceStatusChangedAt: date(now),
      })
      .where(
        and(
          eq(incidents.id, incidentId),
          notInArray(incidents.status, ["deleting"]),
          or(
            sql`${incidents.guidanceStatus} is null`,
            notInArray(incidents.guidanceStatus, [...RUNNING]),
            lt(incidents.guidanceStatusChangedAt, date(staleBefore)),
          ),
        ),
      )
      .returning({ version: incidents.guidanceVersion });
    if (!row) return null;
    // A run that stalled before this one is closed, not left "processing".
    await db()
      .update(guidancePlans)
      .set({ status: "failed", failure: "stalled", updatedAt: date(now) })
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          lt(guidancePlans.version, row.version),
          inArray(guidancePlans.status, [...RUNNING]),
        ),
      );
    await db()
      .insert(guidancePlans)
      .values({
        id: `${incidentId}:${row.version}`,
        incidentId,
        version: row.version,
        reportVersion: input.reportVersion,
        language: input.language,
        jurisdiction: input.jurisdiction,
        status: "queued",
      })
      .onConflictDoNothing();
    return row.version;
  },

  async setPlanStatus(incidentId, version, patch, now) {
    await db()
      .update(incidents)
      .set({
        guidanceStatus: patch.status,
        guidanceStage: patch.stage,
        guidanceFailure: patch.failure,
        guidanceStatusChangedAt: date(now),
      })
      .where(
        and(
          eq(incidents.id, incidentId),
          eq(incidents.guidanceVersion, version),
          notInArray(incidents.status, ["deleting"]),
        ),
      );
    await db()
      .update(guidancePlans)
      .set({ status: patch.status, updatedAt: date(now) })
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          eq(guidancePlans.version, version),
          // A finished plan stays finished.
          inArray(guidancePlans.status, [...RUNNING]),
        ),
      );
  },

  async getPlan(incidentId, version) {
    const [row] = await db()
      .select()
      .from(guidancePlans)
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          eq(guidancePlans.version, version),
        ),
      );
    return row ? toPlan(row) : null;
  },

  async latestPlan(incidentId) {
    const [row] = await db()
      .select()
      .from(guidancePlans)
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          isNotNull(guidancePlans.content),
        ),
      )
      .orderBy(desc(guidancePlans.version))
      .limit(1);
    return row ? toPlan(row) : null;
  },

  async savePlan(incidentId, version, content, meta, now) {
    await db()
      .update(guidancePlans)
      .set({
        content,
        status: "ready",
        failure: null,
        model: meta.model,
        researchModel: meta.researchModel,
        inputTokens: meta.inputTokens,
        outputTokens: meta.outputTokens,
        completedAt: date(now),
        updatedAt: date(now),
      })
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          eq(guidancePlans.version, version),
        ),
      );
  },

  async failPlan(incidentId, version, failure, now) {
    await db()
      .update(guidancePlans)
      .set({
        status: "failed",
        failure,
        completedAt: date(now),
        updatedAt: date(now),
      })
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          eq(guidancePlans.version, version),
        ),
      );
  },

  async saveAnswers(incidentId, version, answers) {
    await db()
      .update(guidancePlans)
      .set({ answers, updatedAt: new Date() })
      .where(
        and(
          eq(guidancePlans.incidentId, incidentId),
          eq(guidancePlans.version, version),
        ),
      );
  },

  async listProgress(incidentId) {
    const rows = await db()
      .select()
      .from(guidanceProgress)
      .where(eq(guidanceProgress.incidentId, incidentId));
    return rows.map((r) => ({
      actionType: r.actionType,
      status: r.status,
      markedBy: r.markedBy,
      updatedAt: r.updatedAt.toISOString(),
      history: r.history,
    }));
  },

  async saveProgress(incidentId, progress) {
    const values = {
      incidentId,
      actionType: progress.actionType,
      status: progress.status,
      markedBy: progress.markedBy,
      history: progress.history,
      updatedAt: date(progress.updatedAt),
    };
    await db()
      .insert(guidanceProgress)
      .values(values)
      .onConflictDoUpdate({
        target: [guidanceProgress.incidentId, guidanceProgress.actionType],
        set: {
          status: values.status,
          markedBy: values.markedBy,
          history: values.history,
          updatedAt: values.updatedAt,
        },
      });
  },

  async removeProgress(incidentId, actionType) {
    await db()
      .delete(guidanceProgress)
      .where(
        and(
          eq(guidanceProgress.incidentId, incidentId),
          eq(guidanceProgress.actionType, actionType),
        ),
      );
  },

  async getResearch(key) {
    const [row] = await db()
      .select()
      .from(guidanceSources)
      .where(eq(guidanceSources.key, key));
    if (!row) return null;
    return {
      key: row.key,
      status: row.status,
      sources: row.sources,
      claims: row.claims,
      model: row.model,
      researchedAt: row.researchedAt?.toISOString() ?? null,
      attemptedAt: row.attemptedAt.toISOString(),
    };
  },

  async saveResearch(entry) {
    const values = {
      key: entry.key,
      status: entry.status,
      sources: entry.sources,
      claims: entry.claims,
      model: entry.model,
      researchedAt: entry.researchedAt ? date(entry.researchedAt) : null,
      attemptedAt: date(entry.attemptedAt),
    };
    await db()
      .insert(guidanceSources)
      .values(values)
      .onConflictDoUpdate({
        target: guidanceSources.key,
        set: { ...values, updatedAt: new Date() },
      });
  },

  async listDocuments(incidentId) {
    const rows = await db()
      .select()
      .from(incidentDocuments)
      .where(eq(incidentDocuments.incidentId, incidentId));
    return rows.map(toDocument);
  },

  async getDocument(incidentId, kind) {
    const [row] = await db()
      .select()
      .from(incidentDocuments)
      .where(eq(incidentDocuments.id, `${incidentId}:${kind}`));
    return row ? toDocument(row) : null;
  },

  async beginDocument(incidentId, kind, now) {
    const [row] = await db()
      .insert(incidentDocuments)
      .values({
        id: `${incidentId}:${kind}`,
        incidentId,
        kind,
        status: "generating",
        generation: 1,
        createdAt: date(now),
        updatedAt: date(now),
      })
      .onConflictDoUpdate({
        target: incidentDocuments.id,
        set: {
          status: "generating",
          failure: null,
          generation: sql`${incidentDocuments.generation} + 1`,
          updatedAt: date(now),
        },
      })
      .returning({ generation: incidentDocuments.generation });
    return row.generation;
  },

  async saveDocument(incidentId, kind, generation, patch, now) {
    const { reviewedAt, ...rest } = patch;
    await db()
      .update(incidentDocuments)
      .set({
        ...rest,
        ...(reviewedAt !== undefined
          ? { reviewedAt: reviewedAt ? date(reviewedAt) : null }
          : {}),
        updatedAt: date(now),
      })
      .where(
        and(
          eq(incidentDocuments.id, `${incidentId}:${kind}`),
          ...(generation !== null
            ? [eq(incidentDocuments.generation, generation)]
            : []),
        ),
      );
  },
};
