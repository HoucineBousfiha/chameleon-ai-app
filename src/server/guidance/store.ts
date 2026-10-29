import type { AppLanguage } from "@/i18n/languages";
import type {
  ActionProgress,
  ActionType,
  Claim,
  DocumentContent,
  DocumentKind,
  GuidanceAnswer,
  GuidanceContent,
  IncidentDocument,
  Jurisdiction,
  PlanFailure,
  PlanStage,
  PlanStatus,
  SourceRecord,
} from "@/lib/guidance/model";

// What guidance needs from storage. drizzle-store.ts implements it on Neon;
// tests use an in-memory one. Dates are ISO strings (Inngest steps
// serialise their results).

export type PlanState = {
  version: number;
  status: PlanStatus | null;
  stage: PlanStage | null;
  failure: PlanFailure | null;
  statusChangedAt: string | null;
};

export type StoredPlan = {
  version: number;
  reportVersion: number;
  language: AppLanguage;
  jurisdiction: Jurisdiction;
  status: PlanStatus;
  content: GuidanceContent | null;
  answers: GuidanceAnswer[];
};

export type CachedResearch = {
  key: string;
  status: "ready" | "failed";
  sources: SourceRecord[];
  claims: Claim[];
  model: string | null;
  researchedAt: string | null;
  attemptedAt: string;
};

export type StoredDocument = IncidentDocument & { generation: number };

export interface GuidanceStore {
  planState(incidentId: string): Promise<PlanState | null>;
  /**
   * Starts plan version n+1 unless one is queued or processing since after
   * `staleBefore`. Atomic: two requests at once start one. Returns the new
   * version, or null if one is already running.
   */
  beginPlan(
    incidentId: string,
    input: {
      reportVersion: number;
      language: AppLanguage;
      jurisdiction: Jurisdiction;
    },
    staleBefore: string,
    now: string,
  ): Promise<number | null>;
  /** Only applies while `version` is the incident's latest plan. */
  setPlanStatus(
    incidentId: string,
    version: number,
    patch: {
      status: PlanStatus;
      stage: PlanStage | null;
      failure: PlanFailure | null;
    },
    now: string,
  ): Promise<void>;
  getPlan(incidentId: string, version: number): Promise<StoredPlan | null>;
  /** The newest plan with content (ready). */
  latestPlan(incidentId: string): Promise<StoredPlan | null>;
  savePlan(
    incidentId: string,
    version: number,
    content: GuidanceContent,
    meta: {
      model: string;
      researchModel: string | null;
      inputTokens: number;
      outputTokens: number;
    },
    now: string,
  ): Promise<void>;
  failPlan(
    incidentId: string,
    version: number,
    failure: PlanFailure,
    now: string,
  ): Promise<void>;
  saveAnswers(
    incidentId: string,
    version: number,
    answers: GuidanceAnswer[],
  ): Promise<void>;

  listProgress(incidentId: string): Promise<ActionProgress[]>;
  saveProgress(incidentId: string, progress: ActionProgress): Promise<void>;
  removeProgress(incidentId: string, actionType: ActionType): Promise<void>;

  getResearch(key: string): Promise<CachedResearch | null>;
  saveResearch(entry: CachedResearch): Promise<void>;

  listDocuments(incidentId: string): Promise<StoredDocument[]>;
  getDocument(
    incidentId: string,
    kind: DocumentKind,
  ): Promise<StoredDocument | null>;
  /** Marks it generating and bumps its generation; returns the new one. */
  beginDocument(
    incidentId: string,
    kind: DocumentKind,
    now: string,
  ): Promise<number>;
  /** Saves a generated or edited version (a stale generation is ignored). */
  saveDocument(
    incidentId: string,
    kind: DocumentKind,
    generation: number | null,
    patch: {
      status: IncidentDocument["status"];
      content?: DocumentContent | null;
      failure?: IncidentDocument["failure"];
      reviewedAt?: string | null;
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
    },
    now: string,
  ): Promise<void>;
}

export const researchKey = (
  country: string,
  topic: ActionType,
  category: string,
  language: AppLanguage,
) => `${country}:${topic}:${category}:${language}`;
