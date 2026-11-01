import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import {
  ACTION_SPECS,
  isActionType,
  isDocumentKind,
  isPlaceCategory,
  STORED_ACTION_STATUSES,
  type ActionProgress,
  type DocumentContent,
  type DocumentKind,
  type GeocodeResult,
  type GuidanceAnswer,
  type GuidanceView,
  type IncidentDocument,
  type Jurisdiction,
  type PlacesResponse,
  type StoredActionStatus,
} from "@/lib/guidance/model";
import { normalizeCountry } from "@/lib/region/resolve";
import { AI_DOCUMENTS, buildChecklist } from "@/server/guidance/documents";
import type { GuidanceStore } from "@/server/guidance/store";
import type { AuthorizeInput, AuthorizeResult } from "@/server/billing/service";
import {
  documentChargeIdOf,
  guidanceChargeIdOf,
} from "@/server/billing/service";
import { parseExpectedCost, type ServiceResult } from "@/server/incidents/service";
import type { IncidentStore, StoredIncident } from "@/server/incidents/store";
import { searchPlaces, type PlacesProvider } from "@/server/places/provider";
import type { RoutingProvider } from "@/server/places/routing";

// The rules behind the guidance API routes (Steps 6–7), apart from HTTP and
// storage so they can be tested. The user id always comes from the verified
// session; anything that isn't the caller's answers 404.

/** Queued or processing for longer than this: the person may restart it. */
export const PLAN_STALL_AFTER_MS = 10 * 60 * 1000;
const ANSWER_MAX_LENGTH = 300;
const BLOCK_MAX_LENGTH = 1200;
const FIELD_MAX_LENGTH = 200;
const DEFAULT_RADIUS_M = 5000;
const MAX_RADIUS_M = 30_000;

export type GuidanceServiceDeps = {
  store: GuidanceStore;
  incidents: IncidentStore;
  queue: {
    send(event: {
      id: string;
      name: string;
      data: Record<string, unknown>;
    }): Promise<void>;
  };
  places: PlacesProvider;
  /** Travel times for nearby places; none without a routing provider. */
  routing?: RoutingProvider | null;
  /** Pays for a plan or a document before it's queued (src/server/billing). */
  billing: {
    authorize(input: AuthorizeInput): Promise<AuthorizeResult>;
    release(chargeId: string, reason: string): Promise<void>;
  };
  now(): Date;
};

/** A refused payment, as the API answers it. */
function refused(payment: Exclude<AuthorizeResult, { kind: "ok" }>) {
  return payment.kind === "payment_required"
    ? { status: 402 as const, body: payment.body }
    : payment.kind === "daily_limit"
      ? { status: 429 as const, body: payment.body }
      : { status: 409 as const, body: payment.body };
}

export type Result<T> = ServiceResult<T>;

const notFound = { status: 404 as const, body: { error: "Not found" } };
const invalid = { status: 400 as const, body: { error: "Invalid request" } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

async function owned(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<StoredIncident | null> {
  if (typeof incidentId !== "string" || !UUID.test(incidentId)) return null;
  const incident = await deps.incidents.getIncident(incidentId.toLowerCase());
  if (!incident || incident.userId !== userId || incident.status === "deleting") {
    return null;
  }
  return incident;
}

/** GET /api/incidents/:id/guidance */
export async function getGuidanceView(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<Result<GuidanceView>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const [state, plan, progress, documents, report] = await Promise.all([
    deps.store.planState(incident.id),
    deps.store.latestPlan(incident.id),
    deps.store.listProgress(incident.id),
    deps.store.listDocuments(incident.id),
    deps.incidents.latestReport(incident.id),
  ]);
  const running = state?.status === "queued" || state?.status === "processing";
  const stalled =
    running &&
    !!state?.statusChangedAt &&
    deps.now().getTime() - Date.parse(state.statusChangedAt) > PLAN_STALL_AFTER_MS;
  return {
    status: 200,
    body: {
      incidentId: incident.id,
      status: state?.status ?? null,
      stage: stalled ? null : (state?.stage ?? null),
      stalled,
      failure: stalled ? "stalled" : (state?.failure ?? null),
      plan: plan?.content ?? null,
      answers: plan?.answers ?? [],
      progress,
      documents: documents.map((d) => ({
        kind: d.kind,
        status: d.status,
        reviewedAt: d.reviewedAt,
      })),
      reportVersion: report?.version ?? null,
      incidentRegion: {
        country: incident.region.country,
        uncertain: incident.region.status !== "resolved",
      },
    },
  };
}

/**
 * Whose rules apply. A country the person gave wins (and is remembered);
 * otherwise the incident's own region, flagged when it was only a guess.
 * The person's language or current position never decide it.
 */
export function resolveJurisdiction(
  incident: StoredIncident,
  confirmed: string | null,
  previous: Jurisdiction | null,
): Jurisdiction {
  if (confirmed) {
    return { country: confirmed, basis: "person_confirmed", uncertain: false };
  }
  if (previous?.basis === "person_confirmed") return previous;
  const { country, status } = incident.region;
  if (!country || status === "unknown") {
    return { country: null, basis: "unknown", uncertain: true };
  }
  return {
    country,
    basis: "incident_region",
    uncertain: status !== "resolved",
  };
}

/**
 * POST /api/incidents/:id/guidance: build (or refresh) the plan. Paid in
 * credits (the free trial's incident gets its first plan free): 402 when
 * it isn't paid for, 409 `cost_changed` when it costs more than shown.
 */
export async function requestGuidance(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<Result<{ status: "queued" | "processing"; version: number }>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const b = isObject(body) ? body : {};
  if (!isAppLanguage(b.language)) return invalid;
  const confirmed = b.country == null ? null : normalizeCountry(b.country);
  if (b.country != null && !confirmed) return invalid;

  const report = await deps.incidents.latestReport(incident.id);
  if (!report) return { status: 409, body: { error: "No report" } };
  const previous = await deps.store.latestPlan(incident.id);
  const jurisdiction = resolveJurisdiction(
    incident,
    confirmed,
    previous?.jurisdiction ?? null,
  );

  const now = deps.now();
  const staleBefore = new Date(now.getTime() - PLAN_STALL_AFTER_MS).toISOString();
  const state = await deps.store.planState(incident.id);
  const runningAnswer = (current: typeof state) => ({
    status: 202 as const,
    body: {
      status: current?.status === "processing" ? ("processing" as const) : ("queued" as const),
      version: current?.version ?? 0,
    },
  });
  // Already being prepared: asking again changes nothing, costs nothing.
  if (
    (state?.status === "queued" || state?.status === "processing") &&
    !!state.statusChangedAt &&
    Date.parse(state.statusChangedAt) >= Date.parse(staleBefore)
  ) {
    return runningAnswer(state);
  }

  // Paid before it's queued, given back if it fails (src/server/billing).
  // Official research only runs with a country, so it costs less without.
  const payFor = (version: number) =>
    deps.billing.authorize({
      userId,
      incidentId: incident.id,
      version,
      operation: "guidance",
      withSources: !!jurisdiction.country,
      firstPlan: !previous,
      expectedCost: parseExpectedCost(body),
    });
  const expected = (state?.version ?? 0) + 1;
  let payment = await payFor(expected);
  if (payment.kind !== "ok") return refused(payment);

  const version = await deps.store.beginPlan(
    incident.id,
    { reportVersion: report.version, language: b.language, jurisdiction },
    staleBefore,
    now.toISOString(),
  );
  if (version !== expected) {
    await deps.billing.release(payment.chargeId, "not_started");
    // Another request started it meanwhile: that one is paid for.
    if (version === null) return runningAnswer(await deps.store.planState(incident.id));
    payment = await payFor(version);
    if (payment.kind !== "ok") {
      const at = deps.now().toISOString();
      await deps.store.failPlan(incident.id, version, "queue_unavailable", at);
      await deps.store.setPlanStatus(
        incident.id,
        version,
        { status: "failed", stage: null, failure: "queue_unavailable" },
        at,
      );
      return refused(payment);
    }
  }
  // A stalled plan this one replaces gives its credits back.
  if (version > 1) {
    await deps.billing.release(guidanceChargeIdOf(incident.id, version - 1), "superseded");
  }
  try {
    await deps.queue.send({
      id: `guidance-${incident.id}-v${version}`,
      name: "incident/guidance.requested",
      data: {
        userId,
        incidentId: incident.id,
        version,
        runKey: `${incident.id}:g${version}`,
      },
    });
  } catch {
    const at = deps.now().toISOString();
    await deps.billing.release(payment.chargeId, "queue_unavailable");
    await deps.store.failPlan(incident.id, version, "queue_unavailable", at);
    await deps.store.setPlanStatus(
      incident.id,
      version,
      { status: "failed", stage: null, failure: "queue_unavailable" },
      at,
    );
    return { status: 503, body: { error: "Unavailable" } };
  }
  return { status: 202, body: { status: "queued", version } };
}

/** POST /api/incidents/:id/guidance/answers */
export async function saveGuidanceAnswers(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<Result<{ answers: GuidanceAnswer[] }>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const b = isObject(body) ? body : {};
  if (typeof b.version !== "number" || !Array.isArray(b.answers) || b.answers.length > 5) {
    return invalid;
  }
  const plan = await deps.store.latestPlan(incident.id);
  if (!plan?.content) return notFound;
  if (plan.version !== b.version) return { status: 409, body: { error: "Plan changed" } };
  const questions = new Map(plan.content.questions.map((q) => [q.id, q.question]));
  const previous = new Map(plan.answers.map((a) => [a.questionId, a]));
  const now = deps.now().toISOString();
  const answers: GuidanceAnswer[] = [];
  for (const item of b.answers) {
    if (!isObject(item)) return invalid;
    const { questionId, answer } = item;
    if (typeof questionId !== "string" || !questions.has(questionId)) return invalid;
    if (typeof answer !== "string") return invalid;
    const text = answer.trim().slice(0, ANSWER_MAX_LENGTH);
    if (!text || answers.some((a) => a.questionId === questionId)) continue;
    const before = previous.get(questionId);
    answers.push({
      questionId,
      question: questions.get(questionId)!,
      answer: text,
      answeredAt: before?.answer === text ? before.answeredAt : now,
    });
  }
  // Answers carried from earlier plans stay (ids scoped "v<n>:…").
  const earlier = plan.answers.filter((a) => a.questionId.includes(":"));
  const all = [...earlier, ...answers];
  await deps.store.saveAnswers(incident.id, plan.version, all);
  return { status: 200, body: { answers: all } };
}

/**
 * POST /api/incidents/:id/guidance/progress. "completed" is only for
 * actions done outside the app, and recorded as the person's word; an
 * action finished by a document or answers is completed by those.
 */
export async function setActionProgress(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<Result<{ progress: ActionProgress }>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident) return notFound;
  const b = isObject(body) ? body : {};
  if (
    !isActionType(b.actionType) ||
    !STORED_ACTION_STATUSES.includes(b.status as StoredActionStatus)
  ) {
    return invalid;
  }
  const actionType = b.actionType;
  const status = b.status as StoredActionStatus;
  const plan = await deps.store.latestPlan(incident.id);
  if (!plan?.content?.actions.some((a) => a.type === actionType)) return notFound;
  if (
    status === "completed" &&
    ACTION_SPECS[actionType].completion.kind !== "person"
  ) {
    return { status: 422, body: { error: "Completed in the app" } };
  }
  const existing = (await deps.store.listProgress(incident.id)).find(
    (p) => p.actionType === actionType,
  );
  const at = deps.now().toISOString();
  const progress: ActionProgress = {
    actionType,
    status,
    markedBy: "person",
    updatedAt: at,
    history: [...(existing?.history ?? []), { status, by: "person" as const, at }].slice(-50),
  };
  await deps.store.saveProgress(incident.id, progress);
  return { status: 200, body: { progress } };
}

// --- documents --------------------------------------------------------------

function documentView(doc: IncidentDocument): IncidentDocument {
  return {
    kind: doc.kind,
    status: doc.status,
    content: doc.content,
    reviewedAt: doc.reviewedAt,
    updatedAt: doc.updatedAt,
    failure: doc.failure,
  };
}

/** GET /api/incidents/:id/documents/:kind */
export async function getDocument(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  kind: unknown,
): Promise<Result<IncidentDocument>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident || !isDocumentKind(kind)) return notFound;
  const doc = await deps.store.getDocument(incident.id, kind);
  return doc ? { status: 200, body: documentView(doc) } : notFound;
}

/**
 * POST /api/incidents/:id/documents/:kind: prepare it (again). Checklists
 * are built at once (no AI, free); written documents are paid in credits
 * and queued (402 / 409 `cost_changed` like an analysis).
 */
export async function requestDocument(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  kind: unknown,
  body: unknown,
): Promise<Result<IncidentDocument>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident || !isDocumentKind(kind)) return notFound;
  const b = isObject(body) ? body : {};
  const language: AppLanguage = isAppLanguage(b.language) ? b.language : incident.language;
  const report = await deps.incidents.latestReport(incident.id);
  if (!report) return { status: 409, body: { error: "No report" } };
  const now = deps.now();
  const existing = await deps.store.getDocument(incident.id, kind);

  if (!AI_DOCUMENTS.has(kind)) {
    const plan = await deps.store.latestPlan(incident.id);
    const content = buildChecklist(
      kind as "evidence_checklist" | "insurance_checklist",
      report.content,
      plan?.content ?? null,
      now,
      existing?.content ?? null,
    );
    const generation = await deps.store.beginDocument(incident.id, kind, now.toISOString());
    await deps.store.saveDocument(
      incident.id,
      kind,
      generation,
      { status: "ready", content, failure: null, reviewedAt: null },
      now.toISOString(),
    );
    const saved = await deps.store.getDocument(incident.id, kind);
    return { status: 200, body: documentView(saved!) };
  }

  if (existing?.status === "generating" &&
    now.getTime() - Date.parse(existing.updatedAt) < PLAN_STALL_AFTER_MS) {
    return { status: 202, body: documentView(existing) };
  }
  // Each written version is paid (credits), and given back if it fails.
  const payFor = (generation: number) =>
    deps.billing.authorize({
      userId,
      incidentId: incident.id,
      version: generation,
      operation: "document",
      documentKind: kind,
      expectedCost: parseExpectedCost(body),
    });
  const expected = (existing?.generation ?? 0) + 1;
  let payment = await payFor(expected);
  if (payment.kind !== "ok") return refused(payment);
  const generation = await deps.store.beginDocument(incident.id, kind, now.toISOString());
  if (generation !== expected) {
    await deps.billing.release(payment.chargeId, "not_started");
    payment = await payFor(generation);
    if (payment.kind !== "ok") {
      await deps.store.saveDocument(
        incident.id,
        kind,
        generation,
        { status: "failed", failure: "ai_unavailable" },
        deps.now().toISOString(),
      );
      return refused(payment);
    }
  }
  // A stalled generation this one replaces gives its credits back.
  if (generation > 1) {
    await deps.billing.release(
      documentChargeIdOf(incident.id, kind, generation - 1),
      "superseded",
    );
  }
  try {
    await deps.queue.send({
      id: `document-${incident.id}-${kind}-g${generation}`,
      name: "incident/document.requested",
      data: {
        userId,
        incidentId: incident.id,
        kind,
        generation,
        language,
        runKey: `${incident.id}:${kind}:${generation}`,
      },
    });
  } catch {
    await deps.billing.release(payment.chargeId, "queue_unavailable");
    await deps.store.saveDocument(
      incident.id,
      kind,
      generation,
      { status: "failed", failure: "ai_unavailable" },
      deps.now().toISOString(),
    );
    return { status: 503, body: { error: "Unavailable" } };
  }
  const saved = await deps.store.getDocument(incident.id, kind);
  return { status: 202, body: documentView(saved!) };
}

/**
 * PUT /api/incidents/:id/documents/:kind: the person's edits (paragraph
 * text, added details, ticked items) and, with `review: true`, their
 * confirmation that they reviewed it. Any later edit asks for a new
 * review. Only text the person can see is editable; where each paragraph
 * comes from stays recorded (edited ones are marked as edited).
 */
export async function saveDocumentEdits(
  deps: GuidanceServiceDeps,
  userId: string,
  incidentId: unknown,
  kind: unknown,
  body: unknown,
): Promise<Result<IncidentDocument>> {
  const incident = await owned(deps, userId, incidentId);
  if (!incident || !isDocumentKind(kind)) return notFound;
  const doc = await deps.store.getDocument(incident.id, kind);
  if (!doc?.content || doc.status !== "ready") return notFound;
  const b = isObject(body) ? body : {};
  const blocks = isObject(b.blocks) ? b.blocks : {};
  const fields = isObject(b.fields) ? b.fields : {};
  const items = isObject(b.items) ? b.items : {};
  if (
    Object.keys(blocks).length > 200 ||
    Object.keys(fields).length > 20 ||
    Object.keys(items).length > 100 ||
    (b.review !== undefined && typeof b.review !== "boolean")
  ) {
    return invalid;
  }

  let changed = false;
  const content: DocumentContent = structuredClone(doc.content);
  for (const section of content.sections) {
    for (const block of section.blocks) {
      const next = blocks[block.id];
      if (next === undefined) continue;
      if (typeof next !== "string") return invalid;
      const text = next.trim().slice(0, BLOCK_MAX_LENGTH);
      if (text !== block.text) {
        block.text = text;
        block.edited = true;
        changed = true;
      }
    }
    section.blocks = section.blocks.filter((block) => block.text);
  }
  for (const field of content.missingFields) {
    const next = fields[field.id];
    if (next === undefined) continue;
    if (typeof next !== "string") return invalid;
    const answer = next.trim().slice(0, FIELD_MAX_LENGTH) || null;
    if (answer !== field.answer) {
      field.answer = answer;
      changed = true;
    }
  }
  for (const item of content.items) {
    const next = items[item.id];
    if (next === undefined) continue;
    if (typeof next !== "boolean") return invalid;
    if (next !== item.checked) {
      item.checked = next;
      changed = true;
    }
  }

  const now = deps.now().toISOString();
  const reviewedAt = b.review === true ? now : changed ? null : doc.reviewedAt;
  await deps.store.saveDocument(
    incident.id,
    kind as DocumentKind,
    null,
    { status: "ready", content, reviewedAt },
    now,
  );
  const saved = await deps.store.getDocument(incident.id, kind);
  return { status: 200, body: documentView(saved!) };
}

// --- places -----------------------------------------------------------------

const roundCoordinate = (v: number) => Math.round(v * 1000) / 1000;

/**
 * POST /api/places/nearby. Coordinates are rounded to about 100 m before
 * they leave the server, and are never stored or logged. Only the place
 * categories an action allows can be searched for it.
 */
export async function nearbyPlaces(
  deps: GuidanceServiceDeps,
  userId: string,
  body: unknown,
): Promise<Result<PlacesResponse>> {
  const b = isObject(body) ? body : {};
  const { latitude, longitude } = b;
  if (
    !isPlaceCategory(b.category) ||
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    !isAppLanguage(b.language)
  ) {
    return invalid;
  }
  // An incident and action given: the category must be one the action can use.
  if (b.incidentId !== undefined) {
    const incident = await owned(deps, userId, b.incidentId);
    if (!incident || !isActionType(b.actionType)) return notFound;
    if (!ACTION_SPECS[b.actionType].places.includes(b.category)) return invalid;
  }
  const radius =
    typeof b.radiusM === "number" && Number.isFinite(b.radiusM)
      ? Math.min(Math.max(Math.round(b.radiusM), 500), MAX_RADIUS_M)
      : DEFAULT_RADIUS_M;
  try {
    const result = await searchPlaces(
      deps.places,
      {
        category: b.category,
        latitude: roundCoordinate(latitude),
        longitude: roundCoordinate(longitude),
        radiusM: radius,
        language: b.language,
        country: normalizeCountry(b.country),
      },
      deps.routing ?? null,
    );
    return { status: 200, body: result };
  } catch {
    return { status: 503, body: { error: "Unavailable" } };
  }
}

/** POST /api/places/geocode: a typed city or address → candidate points. */
export async function geocodePlace(
  deps: GuidanceServiceDeps,
  body: unknown,
): Promise<Result<{ results: GeocodeResult[] }>> {
  const b = isObject(body) ? body : {};
  const query = typeof b.query === "string" ? b.query.trim() : "";
  if (query.length < 2 || query.length > 200 || !isAppLanguage(b.language)) {
    return invalid;
  }
  try {
    return {
      status: 200,
      body: {
        results: await deps.places.geocode(query, b.language, normalizeCountry(b.country)),
      },
    };
  } catch {
    return { status: 503, body: { error: "Unavailable" } };
  }
}
