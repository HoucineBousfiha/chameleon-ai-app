// Guidance (Steps 6–7): what the server stores and the app shows. Shared by
// both sides, so no React Native imports.
//
// A plan is built from the validated report, never from the media, and
// never rewrites it. The AI chooses and words the actions; the code decides
// everything that has to be trustworthy:
// - which actions exist (a fixed catalog; unknown types are rejected), what
//   each one can do in the app, and when it counts as done;
// - which procedural statements are "verified": only a claim whose exact
//   passage was found on the cited page, on an official site of the
//   incident's country (src/server/guidance/verify.ts);
// - places, phone numbers and opening hours: only from a places provider,
//   never from the model.

import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import type { IncidentType } from "@/lib/incidents/model";

export const GUIDANCE_SCHEMA_VERSION = 1;

// --- action catalog ---------------------------------------------------------

export const ACTION_TYPES = [
  "medical_care",
  "preserve_evidence",
  "record_details",
  "official_report",
  "insurance_preparation",
  "factual_statement",
  "timeline_summary",
  "complaint_draft",
  "contact_professional",
  "contact_bank",
  "consular_help",
  "administrative_procedure",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const PLACE_CATEGORIES = [
  "hospital",
  "pharmacy",
  "police",
  "courthouse",
  "local_authority",
  "insurance_office",
  "consulate",
  "lawyer",
  "bank",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export const DOCUMENT_KINDS = [
  "statement",
  "timeline",
  "complaint",
  "evidence_checklist",
  "insurance_checklist",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/**
 * How an action is finished. Opening a website or a map proves nothing, so
 * only these count:
 * - document: the document was reviewed and saved in the app;
 * - answers: the plan's questions for it were answered;
 * - person: the person says they did it outside the app (labelled as such,
 *   never as checked by Chameleon).
 */
export type Completion =
  | { kind: "document"; document: DocumentKind }
  | { kind: "answers" }
  | { kind: "person" };

export type ActionSpec = {
  /** Places that can help with it; the plan may narrow, never widen. */
  places: readonly PlaceCategory[];
  /** Documents the action's workspace offers. */
  documents: readonly DocumentKind[];
  completion: Completion;
  /** Needs official sources (procedures, requirements, deadlines). */
  research: boolean;
};

export const ACTION_SPECS: Record<ActionType, ActionSpec> = {
  medical_care: {
    places: ["hospital", "pharmacy"],
    documents: [],
    completion: { kind: "person" },
    research: false,
  },
  preserve_evidence: {
    places: [],
    documents: ["evidence_checklist"],
    completion: { kind: "document", document: "evidence_checklist" },
    research: false,
  },
  record_details: {
    places: [],
    documents: [],
    completion: { kind: "answers" },
    research: false,
  },
  official_report: {
    places: ["police", "courthouse", "local_authority"],
    documents: ["statement", "complaint", "evidence_checklist"],
    completion: { kind: "person" },
    research: true,
  },
  insurance_preparation: {
    places: ["insurance_office"],
    documents: ["insurance_checklist", "statement"],
    completion: { kind: "document", document: "insurance_checklist" },
    research: true,
  },
  factual_statement: {
    places: [],
    documents: ["statement"],
    completion: { kind: "document", document: "statement" },
    research: false,
  },
  timeline_summary: {
    places: [],
    documents: ["timeline"],
    completion: { kind: "document", document: "timeline" },
    research: false,
  },
  complaint_draft: {
    places: [],
    documents: ["complaint"],
    completion: { kind: "document", document: "complaint" },
    research: false,
  },
  contact_professional: {
    places: ["lawyer"],
    documents: ["statement"],
    completion: { kind: "person" },
    research: false,
  },
  contact_bank: {
    places: ["bank"],
    documents: [],
    completion: { kind: "person" },
    research: true,
  },
  consular_help: {
    places: ["consulate"],
    documents: [],
    completion: { kind: "person" },
    research: false,
  },
  administrative_procedure: {
    places: ["local_authority", "police"],
    documents: [],
    completion: { kind: "person" },
    research: true,
  },
};

/**
 * Actions worth considering per category, before the AI narrows them to
 * this incident. Also decides which official topics are researched live
 * for each plan.
 */
export const CANDIDATE_ACTIONS: Record<IncidentType | "unknown", ActionType[]> =
  {
    accident: [
      "medical_care",
      "preserve_evidence",
      "record_details",
      "official_report",
      "insurance_preparation",
      "factual_statement",
      "timeline_summary",
      "contact_professional",
    ],
    theft: [
      "preserve_evidence",
      "record_details",
      "official_report",
      "contact_bank",
      "administrative_procedure",
      "insurance_preparation",
      "factual_statement",
      "complaint_draft",
      "consular_help",
    ],
    scam: [
      "contact_bank",
      "preserve_evidence",
      "record_details",
      "official_report",
      "factual_statement",
      "complaint_draft",
      "timeline_summary",
      "contact_professional",
    ],
    harassment: [
      "medical_care",
      "preserve_evidence",
      "record_details",
      "official_report",
      "factual_statement",
      "complaint_draft",
      "timeline_summary",
      "contact_professional",
    ],
    dispute: [
      "preserve_evidence",
      "record_details",
      "factual_statement",
      "timeline_summary",
      "contact_professional",
      "official_report",
      "medical_care",
    ],
    property_damage: [
      "preserve_evidence",
      "record_details",
      "insurance_preparation",
      "official_report",
      "factual_statement",
      "timeline_summary",
      "contact_professional",
    ],
    other: [
      "preserve_evidence",
      "record_details",
      "factual_statement",
      "timeline_summary",
      "official_report",
      "contact_professional",
      "medical_care",
    ],
    unknown: [
      "preserve_evidence",
      "record_details",
      "factual_statement",
      "timeline_summary",
      "official_report",
      "contact_professional",
      "medical_care",
    ],
  };

// --- safety -----------------------------------------------------------------

/** Why the plan opens with safety. Found by rules, sometimes also by the AI. */
export const SAFETY_SIGNALS = [
  "injury",
  "weapon",
  "fire",
  "threat",
  "assault",
] as const;
export type SafetySignal = (typeof SAFETY_SIGNALS)[number];

/**
 * none: a quiet emergency row at the bottom. check: a calm "is anyone hurt
 * or in danger?" card first. urgent: the emergency numbers come first.
 */
export const SAFETY_LEVELS = ["none", "check", "urgent"] as const;
export type SafetyLevel = (typeof SAFETY_LEVELS)[number];

export type Safety = { level: SafetyLevel; signals: SafetySignal[] };

// --- jurisdiction -----------------------------------------------------------

/**
 * Whose rules apply: the incident's country, never the person's language
 * or where they are now. incident_region: frozen when the incident was
 * first sent (resolved from where the device was). person_confirmed: the
 * person said where it happened. unknown: no country, so no procedures.
 */
export type Jurisdiction = {
  country: string | null;
  basis: "incident_region" | "person_confirmed" | "unknown";
  /** The incident's region was only a guess (connection or settings). */
  uncertain: boolean;
};

// --- sources ----------------------------------------------------------------

/**
 * Researched live for each plan (Google Search through Gemini), checked in
 * code, never kept anywhere but the plan that cites them.
 *
 * verified: the passage is on the page, the page is an official site of the
 * jurisdiction, and it describes rules or procedures in force. general: the
 * passage is on the page, but the site isn't official (or it's general
 * advice). requires_confirmation: see ClaimNote. could_not_verify: the
 * passage isn't on the page. source_unavailable: the page couldn't be
 * fetched.
 */
export const CLAIM_STATUSES = [
  "verified",
  "general",
  "requires_confirmation",
  "could_not_verify",
  "source_unavailable",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_KINDS = [
  "where",
  "document",
  "deadline",
  "procedure",
  "cost",
  "contact",
  "other",
] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];

/**
 * Why a claim needs confirming: pdf (the PDF's text couldn't be searched
 * reliably), conflict (sources disagree), proposed (a bill or draft, not
 * law yet), outdated (replaced or no longer in force), unclear (whether it
 * is still in force couldn't be told).
 */
export const CLAIM_NOTES = [
  "pdf",
  "conflict",
  "proposed",
  "outdated",
  "unclear",
] as const;
export type ClaimNote = (typeof CLAIM_NOTES)[number];

export type SourceRecord = {
  id: string;
  url: string;
  domain: string;
  title: string | null;
  publisher: string | null;
  official: boolean;
  /** When our server fetched it to check the passage. */
  retrievedAt: string;
  /** null: fetched, readable. Otherwise why it couldn't be checked. */
  fetchIssue: "unavailable" | "unreadable" | null;
};

export type Claim = {
  id: string;
  sourceId: string;
  topic: ActionType;
  kind: ClaimKind;
  /** In the plan language. */
  statement: string;
  /** Verbatim from the page, in the page's language. */
  quote: string;
  status: ClaimStatus;
  /** Set when status is requires_confirmation (older plans: absent). */
  note?: ClaimNote | null;
  /** contact claims: an official number, in E.164, found in the quote. */
  phone?: string | null;
};

// --- the plan ---------------------------------------------------------------

export const PRIORITIES = ["urgent", "high", "normal", "optional"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type GuidanceAction = {
  type: ActionType;
  priority: Priority;
  title: string;
  /** What to do, in one or two sentences. */
  what: string;
  why: string;
  steps: string[];
  /** Generally useful to have ready (never presented as required). */
  needs: string[];
  placeCategories: PlaceCategory[];
  claimIds: string[];
  /** Must be finished (or set aside) first. */
  dependsOn: ActionType[];
  /** Either this or that one, not both. */
  alternativeTo: ActionType | null;
  /** Plan questions that must be answered before this is ready. */
  questionIds: string[];
  limitations: string[];
};

export type GuidanceQuestion = { id: string; question: string };

export type GuidanceAnswer = {
  questionId: string;
  question: string;
  answer: string;
  answeredAt: string;
};

export type GuidanceContent = {
  schemaVersion: typeof GUIDANCE_SCHEMA_VERSION;
  version: number;
  /** The report version the plan was built from. */
  reportVersion: number;
  language: AppLanguage;
  generatedAt: string;
  jurisdiction: Jurisdiction;
  safety: Safety;
  /** One or two sentences: where things stand. */
  overview: string;
  actions: GuidanceAction[];
  questions: GuidanceQuestion[];
  sources: SourceRecord[];
  claims: Claim[];
  /** official: official sources were searched for this country. */
  coverage: "official" | "general";
  limitations: string[];
};

// --- progress ---------------------------------------------------------------

/**
 * What the person or the app recorded; the rest is derived. not_started:
 * an earlier mark was undone (kept so the history stays).
 */
export const STORED_ACTION_STATUSES = [
  "not_started",
  "in_progress",
  "completed",
  "not_applicable",
] as const;
export type StoredActionStatus = (typeof STORED_ACTION_STATUSES)[number];

export type ActionProgress = {
  actionType: ActionType;
  status: StoredActionStatus;
  /** app: a completion condition was met. person: they said so. */
  markedBy: "app" | "person";
  updatedAt: string;
  /** Every change, oldest first: a refreshed plan never rewrites it. */
  history: { status: StoredActionStatus; by: "app" | "person"; at: string }[];
};

export const ACTION_STATUSES = [
  "not_started",
  "in_progress",
  "waiting_info",
  "ready_for_review",
  "completed",
  "blocked",
  "not_applicable",
] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

// --- documents --------------------------------------------------------------

/** Where a sentence comes from; edited text becomes the person's own. */
export const BLOCK_BASES = [
  "observed",
  "user_provided",
  "interpretation",
  "uncertain",
] as const;
export type BlockBasis = (typeof BLOCK_BASES)[number];

export type DocumentBlock = {
  id: string;
  text: string;
  basis: BlockBasis;
  /** A time from the report (capture or finding), as stored there. */
  at: string | null;
  approximate: boolean;
  observationIds: string[];
  evidenceIds: string[];
  edited: boolean;
};

export type DocumentSection = {
  id: string;
  heading: string;
  blocks: DocumentBlock[];
};

export type MissingField = {
  id: string;
  label: string;
  answer: string | null;
};

export const CHECKLIST_GROUPS = [
  "attached",
  "required_verified",
  "to_confirm",
  "useful",
  "missing",
] as const;
export type ChecklistGroup = (typeof CHECKLIST_GROUPS)[number];

export type ChecklistItem = {
  id: string;
  label: string;
  group: ChecklistGroup;
  checked: boolean;
  /** The claim behind a "required" or "to confirm" item. */
  claimId: string | null;
  evidenceId: string | null;
};

export type DocumentContent = {
  schemaVersion: typeof GUIDANCE_SCHEMA_VERSION;
  kind: DocumentKind;
  language: AppLanguage;
  reportVersion: number;
  generatedAt: string;
  title: string;
  sections: DocumentSection[];
  missingFields: MissingField[];
  items: ChecklistItem[];
  /** Claims and sources a checklist cites (copied from the plan). */
  claims: Claim[];
  sources: SourceRecord[];
};

export const DOCUMENT_STATUSES = ["generating", "ready", "failed"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export type IncidentDocument = {
  kind: DocumentKind;
  status: DocumentStatus;
  content: DocumentContent | null;
  reviewedAt: string | null;
  updatedAt: string;
  failure: "ai_unavailable" | "invalid_output" | "no_report" | null;
};

// --- places -----------------------------------------------------------------

export type PlaceHours =
  /** The provider says open or closed right now (Google only). */
  | { kind: "open_now" | "closed_now"; lines: string[] }
  /** Listed hours, not evaluated: the person reads them. */
  | { kind: "listed"; lines: string[] }
  | { kind: "unknown" };

export type Place = {
  id: string;
  provider: "google" | "osm";
  name: string;
  address: string | null;
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  /** Straight-line distance from the search point, in metres. */
  distanceM: number;
  /** Time by car from the search point, from a routing provider; absent when unknown. */
  drivingS?: number | null;
  /** E.164, validated; null when the provider has none or it's invalid. */
  phone: string | null;
  website: string | null;
  hours: PlaceHours;
  /** Hospitals tagged as having an emergency department. */
  emergency: boolean;
  /** Provider's own page for the place, when it has one. */
  providerUrl: string | null;
  retrievedAt: string;
};

export type PlacesResponse = {
  places: Place[];
  provider: "google" | "osm";
  attribution: string;
  radiusM: number;
};

export type GeocodeResult = {
  label: string;
  latitude: number;
  longitude: number;
  country: string | null;
};

// --- API --------------------------------------------------------------------

export const PLAN_STATUSES = ["queued", "processing", "ready", "failed"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** Which part of the plan is being prepared (shown as real steps). */
export const PLAN_STAGES = ["sources", "plan"] as const;
export type PlanStage = (typeof PLAN_STAGES)[number];

export const PLAN_FAILURES = [
  "no_report",
  "ai_unavailable",
  "invalid_output",
  "queue_unavailable",
  "stalled",
  "unknown",
] as const;
export type PlanFailure = (typeof PLAN_FAILURES)[number];

/** GET /api/incidents/:id/guidance */
export type GuidanceView = {
  incidentId: string;
  /** null: never requested. */
  status: PlanStatus | null;
  stage: PlanStage | null;
  stalled: boolean;
  failure: PlanFailure | null;
  /** Latest finished plan; kept while a refresh runs or after it fails. */
  plan: GuidanceContent | null;
  answers: GuidanceAnswer[];
  progress: ActionProgress[];
  documents: { kind: DocumentKind; status: DocumentStatus; reviewedAt: string | null }[];
  /** Latest report version: newer than plan.reportVersion means refreshable. */
  reportVersion: number | null;
  /** The incident's own region, for the "where did this happen" question. */
  incidentRegion: { country: string | null; uncertain: boolean };
};

// --- guards -----------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isStringOrNull = (v: unknown) => v === null || isString(v);
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (v: unknown): v is T =>
    values.includes(v as T);
const arrayOf = (v: unknown, item: (x: unknown) => boolean) =>
  Array.isArray(v) && v.every(item);

export const isActionType = oneOf(ACTION_TYPES);
export const isPlaceCategory = oneOf(PLACE_CATEGORIES);
export const isDocumentKind = oneOf(DOCUMENT_KINDS);
export const isClaimStatus = oneOf(CLAIM_STATUSES);

function isAction(v: unknown): v is GuidanceAction {
  return (
    isObject(v) &&
    isActionType(v.type) &&
    oneOf(PRIORITIES)(v.priority) &&
    isString(v.title) &&
    isString(v.what) &&
    isString(v.why) &&
    arrayOf(v.steps, isString) &&
    arrayOf(v.needs, isString) &&
    arrayOf(v.placeCategories, isPlaceCategory) &&
    arrayOf(v.claimIds, isString) &&
    arrayOf(v.dependsOn, isActionType) &&
    (v.alternativeTo === null || isActionType(v.alternativeTo)) &&
    arrayOf(v.questionIds, isString) &&
    arrayOf(v.limitations, isString)
  );
}

function isSource(v: unknown): v is SourceRecord {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.url) &&
    isString(v.domain) &&
    isStringOrNull(v.title) &&
    isStringOrNull(v.publisher) &&
    typeof v.official === "boolean" &&
    isString(v.retrievedAt) &&
    (v.fetchIssue === null ||
      v.fetchIssue === "unavailable" ||
      v.fetchIssue === "unreadable")
  );
}

function isClaim(v: unknown): v is Claim {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.sourceId) &&
    isActionType(v.topic) &&
    oneOf(CLAIM_KINDS)(v.kind) &&
    isString(v.statement) &&
    isString(v.quote) &&
    isClaimStatus(v.status) &&
    (v.note === undefined || v.note === null || oneOf(CLAIM_NOTES)(v.note)) &&
    (v.phone === undefined || v.phone === null || isString(v.phone))
  );
}

export function isGuidanceContent(v: unknown): v is GuidanceContent {
  if (!isObject(v) || v.schemaVersion !== GUIDANCE_SCHEMA_VERSION) return false;
  const j = v.jurisdiction;
  const s = v.safety;
  return (
    typeof v.version === "number" &&
    typeof v.reportVersion === "number" &&
    isAppLanguage(v.language) &&
    isString(v.generatedAt) &&
    isObject(j) &&
    isStringOrNull(j.country) &&
    oneOf(["incident_region", "person_confirmed", "unknown"] as const)(
      j.basis,
    ) &&
    typeof j.uncertain === "boolean" &&
    isObject(s) &&
    oneOf(SAFETY_LEVELS)(s.level) &&
    arrayOf(s.signals, oneOf(SAFETY_SIGNALS)) &&
    isString(v.overview) &&
    arrayOf(v.actions, isAction) &&
    arrayOf(
      v.questions,
      (q) => isObject(q) && isString(q.id) && isString(q.question),
    ) &&
    arrayOf(v.sources, isSource) &&
    arrayOf(v.claims, isClaim) &&
    (v.coverage === "official" || v.coverage === "general") &&
    arrayOf(v.limitations, isString)
  );
}

function isProgress(v: unknown): v is ActionProgress {
  return (
    isObject(v) &&
    isActionType(v.actionType) &&
    oneOf(STORED_ACTION_STATUSES)(v.status) &&
    (v.markedBy === "app" || v.markedBy === "person") &&
    isString(v.updatedAt) &&
    Array.isArray(v.history)
  );
}

function isBlock(v: unknown): v is DocumentBlock {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.text) &&
    oneOf(BLOCK_BASES)(v.basis) &&
    isStringOrNull(v.at) &&
    typeof v.approximate === "boolean" &&
    arrayOf(v.observationIds, isString) &&
    arrayOf(v.evidenceIds, isString) &&
    typeof v.edited === "boolean"
  );
}

export function isDocumentContent(v: unknown): v is DocumentContent {
  return (
    isObject(v) &&
    v.schemaVersion === GUIDANCE_SCHEMA_VERSION &&
    isDocumentKind(v.kind) &&
    isAppLanguage(v.language) &&
    typeof v.reportVersion === "number" &&
    isString(v.generatedAt) &&
    isString(v.title) &&
    arrayOf(
      v.sections,
      (s) =>
        isObject(s) &&
        isString(s.id) &&
        isString(s.heading) &&
        arrayOf(s.blocks, isBlock),
    ) &&
    arrayOf(
      v.missingFields,
      (f) =>
        isObject(f) && isString(f.id) && isString(f.label) && isStringOrNull(f.answer),
    ) &&
    arrayOf(
      v.items,
      (i) =>
        isObject(i) &&
        isString(i.id) &&
        isString(i.label) &&
        oneOf(CHECKLIST_GROUPS)(i.group) &&
        typeof i.checked === "boolean" &&
        isStringOrNull(i.claimId) &&
        isStringOrNull(i.evidenceId),
    ) &&
    arrayOf(v.claims, isClaim) &&
    arrayOf(v.sources, isSource)
  );
}

export function parseGuidanceView(v: unknown): GuidanceView | null {
  if (!isObject(v)) return null;
  const region = v.incidentRegion;
  if (
    !isString(v.incidentId) ||
    !(v.status === null || oneOf(PLAN_STATUSES)(v.status)) ||
    !(v.stage === null || oneOf(PLAN_STAGES)(v.stage)) ||
    typeof v.stalled !== "boolean" ||
    !(v.failure === null || oneOf(PLAN_FAILURES)(v.failure)) ||
    !(v.plan === null || isGuidanceContent(v.plan)) ||
    !arrayOf(
      v.answers,
      (a) =>
        isObject(a) &&
        isString(a.questionId) &&
        isString(a.question) &&
        isString(a.answer) &&
        isString(a.answeredAt),
    ) ||
    !arrayOf(v.progress, isProgress) ||
    !arrayOf(
      v.documents,
      (d) =>
        isObject(d) &&
        isDocumentKind(d.kind) &&
        oneOf(DOCUMENT_STATUSES)(d.status) &&
        isStringOrNull(d.reviewedAt),
    ) ||
    !(v.reportVersion === null || typeof v.reportVersion === "number") ||
    !isObject(region) ||
    !isStringOrNull(region.country) ||
    typeof region.uncertain !== "boolean"
  ) {
    return null;
  }
  return v as GuidanceView;
}

export function parseIncidentDocument(v: unknown): IncidentDocument | null {
  if (
    !isObject(v) ||
    !isDocumentKind(v.kind) ||
    !oneOf(DOCUMENT_STATUSES)(v.status) ||
    !(v.content === null || isDocumentContent(v.content)) ||
    !isStringOrNull(v.reviewedAt) ||
    !isString(v.updatedAt) ||
    !(
      v.failure === null ||
      v.failure === "ai_unavailable" ||
      v.failure === "invalid_output" ||
      v.failure === "no_report"
    )
  ) {
    return null;
  }
  return v as IncidentDocument;
}
