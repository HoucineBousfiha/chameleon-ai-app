import type {
  ActionProgress,
  PlanFailure,
  PlanStage,
  PlanStatus,
} from "@/lib/guidance/model";
import type {
  CachedResearch,
  GuidanceStore,
  StoredDocument,
  StoredPlan,
} from "@/server/guidance/store";

// The guidance store in memory, for tests. Same contract as drizzle-store.ts
// (atomic plan start, latest-version guard, generation guard on documents).

export type MemoryGuidanceStore = GuidanceStore & {
  states: Map<
    string,
    {
      version: number;
      status: PlanStatus | null;
      stage: PlanStage | null;
      failure: PlanFailure | null;
      statusChangedAt: string | null;
    }
  >;
  plans: Map<string, StoredPlan & { incidentId: string }>;
  progress: Map<string, ActionProgress>;
  research: Map<string, CachedResearch>;
  documents: Map<string, StoredDocument>;
};

const clone = <T>(v: T): T => structuredClone(v);
const RUNNING = new Set(["queued", "processing"]);

export function memoryGuidanceStore(): MemoryGuidanceStore {
  const states: MemoryGuidanceStore["states"] = new Map();
  const plans: MemoryGuidanceStore["plans"] = new Map();
  const progress: MemoryGuidanceStore["progress"] = new Map();
  const research: MemoryGuidanceStore["research"] = new Map();
  const documents: MemoryGuidanceStore["documents"] = new Map();
  const state = (id: string) =>
    states.get(id) ?? {
      version: 0,
      status: null,
      stage: null,
      failure: null,
      statusChangedAt: null,
    };

  const store: MemoryGuidanceStore = {
    states,
    plans,
    progress,
    research,
    documents,

    async planState(incidentId) {
      return clone(state(incidentId));
    },
    async beginPlan(incidentId, input, staleBefore, now) {
      const s = state(incidentId);
      if (
        s.status &&
        RUNNING.has(s.status) &&
        s.statusChangedAt &&
        s.statusChangedAt >= staleBefore
      ) {
        return null;
      }
      const version = s.version + 1;
      states.set(incidentId, {
        version,
        status: "queued",
        stage: null,
        failure: null,
        statusChangedAt: now,
      });
      plans.set(`${incidentId}:${version}`, {
        incidentId,
        version,
        reportVersion: input.reportVersion,
        language: input.language,
        jurisdiction: clone(input.jurisdiction),
        status: "queued",
        content: null,
        answers: [],
      });
      return version;
    },
    async setPlanStatus(incidentId, version, patch, now) {
      const s = state(incidentId);
      if (s.version !== version) return;
      states.set(incidentId, { ...s, ...patch, statusChangedAt: now });
      const plan = plans.get(`${incidentId}:${version}`);
      if (plan && RUNNING.has(plan.status)) plan.status = patch.status;
    },
    async getPlan(incidentId, version) {
      const plan = plans.get(`${incidentId}:${version}`);
      return plan ? clone(plan) : null;
    },
    async latestPlan(incidentId) {
      const ready = [...plans.values()]
        .filter((p) => p.incidentId === incidentId && p.content)
        .sort((a, b) => b.version - a.version);
      return ready[0] ? clone(ready[0]) : null;
    },
    async savePlan(incidentId, version, content) {
      const plan = plans.get(`${incidentId}:${version}`);
      if (plan) Object.assign(plan, { content: clone(content), status: "ready" });
    },
    async failPlan(incidentId, version) {
      const plan = plans.get(`${incidentId}:${version}`);
      if (plan) plan.status = "failed";
    },
    async saveAnswers(incidentId, version, answers) {
      const plan = plans.get(`${incidentId}:${version}`);
      if (plan) plan.answers = clone(answers);
    },
    async listProgress(incidentId) {
      return [...progress.entries()]
        .filter(([key]) => key.startsWith(`${incidentId}:`))
        .map(([, p]) => clone(p));
    },
    async saveProgress(incidentId, p) {
      progress.set(`${incidentId}:${p.actionType}`, clone(p));
    },
    async removeProgress(incidentId, actionType) {
      progress.delete(`${incidentId}:${actionType}`);
    },
    async getResearch(key) {
      const entry = research.get(key);
      return entry ? clone(entry) : null;
    },
    async saveResearch(entry) {
      research.set(entry.key, clone(entry));
    },
    async listDocuments(incidentId) {
      return [...documents.entries()]
        .filter(([key]) => key.startsWith(`${incidentId}:`))
        .map(([, d]) => clone(d));
    },
    async getDocument(incidentId, kind) {
      const doc = documents.get(`${incidentId}:${kind}`);
      return doc ? clone(doc) : null;
    },
    async beginDocument(incidentId, kind, now) {
      const key = `${incidentId}:${kind}`;
      const existing = documents.get(key);
      const generation = (existing?.generation ?? 0) + 1;
      documents.set(key, {
        kind,
        status: "generating",
        content: existing?.content ?? null,
        failure: null,
        reviewedAt: existing?.reviewedAt ?? null,
        updatedAt: now,
        generation,
      });
      return generation;
    },
    async saveDocument(incidentId, kind, generation, patch, now) {
      const doc = documents.get(`${incidentId}:${kind}`);
      if (!doc || (generation !== null && doc.generation !== generation)) return;
      Object.assign(doc, clone(patch), { updatedAt: now });
    },
  };
  return store;
}
