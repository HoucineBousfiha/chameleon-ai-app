import type { AppLanguage } from "@/i18n/languages";
import {
  ACTION_SPECS,
  CANDIDATE_ACTIONS,
  GUIDANCE_SCHEMA_VERSION,
  type ActionType,
  type Claim,
  type GuidanceContent,
  type PlanFailure,
  type SourceRecord,
} from "@/lib/guidance/model";
import { assessSafety, mergeSafety } from "@/lib/guidance/safety";
import type { IncidentType } from "@/lib/incidents/model";
import { countryName } from "@/lib/region/country-names";
import type { Usage } from "@/server/gemini";
import { buildPrompt, systemInstruction } from "@/server/guidance/prompt";
import {
  researchKey,
  type CachedResearch,
  type GuidanceStore,
} from "@/server/guidance/store";
import {
  InvalidGuidance,
  parseModelJson,
  validateGuidance,
} from "@/server/guidance/validate";
import {
  verifyClaims,
  type PageFetcher,
  type RawClaim,
} from "@/server/guidance/verify";
import type { IncidentStore } from "@/server/incidents/store";

// Step 6 in the background, from a requested plan to a stored one:
//
//   load → safety (rules, no AI) → official sources per topic (cached,
//   researched with a generic question, checked against each page)
//        → compose (one text-only model call) → validate → save
//
// Each stage is a step: Inngest retries it and never re-runs one that
// finished. A failed search makes the plan general, not failed; a failed
// plan keeps the previous one on screen. The report is never changed.

export type StepRunner = <T>(id: string, fn: () => Promise<T>) => Promise<T>;

export type GuidanceDeps = {
  store: GuidanceStore;
  incidents: Pick<IncidentStore, "getIncident" | "latestReport">;
  models: { plan: string; research: string };
  research(request: {
    country: string;
    topic: ActionType;
    category: IncidentType | "unknown";
    language: AppLanguage;
  }): Promise<RawClaim[]>;
  fetchPage: PageFetcher;
  compose(request: {
    systemInstruction: string;
    prompt: string;
  }): Promise<{ text: string; finishReason: string | null; usage: Usage }>;
  now(): Date;
};

export type GuidanceEvent = {
  userId: string;
  incidentId: string;
  version: number;
};

export type GuidanceResult =
  | { outcome: "ready"; actions: number; claims: number }
  | { outcome: "failed"; failure: PlanFailure }
  | { outcome: "skipped"; reason: "not-found" | "superseded" | "already-finished" };

/** Fresh research is reused this long; a failed one after six hours. */
export const RESEARCH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const RESEARCH_RETRY_MS = 6 * 60 * 60 * 1000;
const MAX_TOPICS = 3;

const BAD_FINISH = new Set([
  "MAX_TOKENS",
  "SAFETY",
  "RECITATION",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "OTHER",
]);

/** Topics to research for this incident: official ones, in catalog order. */
export function researchTopics(category: IncidentType | "unknown") {
  return CANDIDATE_ACTIONS[category]
    .filter((t) => ACTION_SPECS[t].research)
    .slice(0, MAX_TOPICS);
}

function usable(entry: CachedResearch | null, now: Date) {
  if (!entry) return false;
  const age = (iso: string | null) =>
    iso ? now.getTime() - Date.parse(iso) : Infinity;
  return entry.status === "ready"
    ? age(entry.researchedAt) < RESEARCH_TTL_MS
    : age(entry.attemptedAt) < RESEARCH_RETRY_MS;
}

export async function runGuidancePipeline(
  event: GuidanceEvent,
  run: StepRunner,
  deps: GuidanceDeps,
): Promise<GuidanceResult> {
  const { userId, incidentId, version } = event;
  const { store } = deps;

  const loaded = await run("load", async () => {
    const incident = await deps.incidents.getIncident(incidentId);
    if (!incident || incident.userId !== userId || incident.status === "deleting") {
      return { skip: "not-found" as const };
    }
    const state = await store.planState(incidentId);
    if (!state || state.version !== version) return { skip: "superseded" as const };
    const plan = await store.getPlan(incidentId, version);
    if (!plan) return { skip: "not-found" as const };
    if (plan.status === "ready" || plan.status === "failed") {
      return { skip: "already-finished" as const };
    }
    const report = await deps.incidents.latestReport(incidentId);
    const previous = await store.latestPlan(incidentId);
    const progress = await store.listProgress(incidentId);
    await store.setPlanStatus(
      incidentId,
      version,
      { status: "processing", stage: "sources", failure: null },
      deps.now().toISOString(),
    );
    // Earlier answers carry over, with ids scoped to their plan version:
    // a new plan's "q1" is another question.
    const answers = (previous?.answers ?? []).map((a) => ({
      ...a,
      questionId: a.questionId.includes(":")
        ? a.questionId
        : `v${previous!.version}:${a.questionId}`,
    }));
    return { plan, report: report?.content ?? null, answers, progress };
  });
  if ("skip" in loaded) return { outcome: "skipped", reason: loaded.skip! };
  const { plan, report, answers, progress } = loaded;

  const fail = async (failure: PlanFailure): Promise<GuidanceResult> => {
    await run("mark-failed", async () => {
      const now = deps.now().toISOString();
      await store.failPlan(incidentId, version, failure, now);
      await store.setPlanStatus(
        incidentId,
        version,
        { status: "failed", stage: null, failure },
        now,
      );
    });
    return { outcome: "failed", failure };
  };
  if (!report) return fail("no_report");

  const category = report.category.value;
  const language = plan.language;
  const country = plan.jurisdiction.country;
  const safety = assessSafety(report);

  // Official sources, one topic at a time in parallel. No country: none.
  let researchFailed = false;
  const found: { sources: SourceRecord[]; claims: Claim[] }[] = [];
  if (country) {
    const results = await Promise.all(
      researchTopics(category).map(async (topic) => {
        try {
          return await run(`sources-${topic}`, async () => {
            const key = researchKey(country, topic, category, language);
            const now = deps.now();
            const cached = await store.getResearch(key);
            if (usable(cached, now)) return cached!;
            let entry: CachedResearch;
            try {
              const raw = await deps.research({ country, topic, category, language });
              const checked = await verifyClaims(
                raw,
                { country, topic, now },
                deps.fetchPage,
              );
              entry = {
                key,
                status: "ready",
                sources: checked.sources.map((s) => ({ ...s, id: `${topic}.${s.id}` })),
                claims: checked.claims.map((c) => ({
                  ...c,
                  sourceId: `${topic}.${c.sourceId}`,
                })),
                model: deps.models.research,
                researchedAt: now.toISOString(),
                attemptedAt: now.toISOString(),
              };
            } catch {
              // Remembered for a few hours, so a broken search isn't paid for on
              // every plan; earlier findings are kept meanwhile.
              entry = {
                key,
                status: "failed",
                sources: cached?.sources ?? [],
                claims: cached?.claims ?? [],
                model: deps.models.research,
                researchedAt: cached?.researchedAt ?? null,
                attemptedAt: now.toISOString(),
              };
            }
            await store.saveResearch(entry);
            return entry;
          });
        } catch {
          return null;
        }
      }),
    );
    for (const entry of results) {
      if (!entry || (entry.status === "failed" && entry.claims.length === 0)) {
        researchFailed = true;
      }
      if (entry) found.push({ sources: entry.sources, claims: entry.claims });
    }
  }
  const sources = found.flatMap((f) => f.sources);
  const claims = found.flatMap((f) => f.claims);

  await run("stage-plan", () =>
    store.setPlanStatus(
      incidentId,
      version,
      { status: "processing", stage: "plan", failure: null },
      deps.now().toISOString(),
    ),
  );

  let composed: { guidance: ReturnType<typeof validateGuidance>; usage: Usage };
  try {
    composed = await run("compose", async () => {
      const response = await deps.compose({
        systemInstruction: systemInstruction(language),
        prompt: buildPrompt({
          report,
          jurisdiction: plan.jurisdiction,
          countryName: country ? countryName(country, "en") : null,
          safety,
          answers,
          progress,
          candidates: CANDIDATE_ACTIONS[category],
          claims,
          researchFailed,
        }),
      });
      if (response.finishReason && BAD_FINISH.has(response.finishReason)) {
        throw new InvalidGuidance(`finish ${response.finishReason}`);
      }
      // Invalid output throws here, so Inngest asks the model again.
      return {
        guidance: validateGuidance(parseModelJson(response.text), claims),
        usage: response.usage,
      };
    });
  } catch (error) {
    return fail(
      error instanceof InvalidGuidance ||
        /Invalid guidance output/.test(String((error as Error)?.message ?? error))
        ? "invalid_output"
        : "ai_unavailable",
    );
  }

  const counts = await run("save-plan", async () => {
    const now = deps.now();
    const { guidance } = composed;
    const used = new Set(guidance.actions.flatMap((a) => a.claimIds));
    const keptClaims = claims.filter((c) => used.has(c.id));
    const keptSources = sources.filter((s) =>
      keptClaims.some((c) => c.sourceId === s.id),
    );
    const content: GuidanceContent = {
      schemaVersion: GUIDANCE_SCHEMA_VERSION,
      version,
      reportVersion: plan.reportVersion,
      language,
      generatedAt: now.toISOString(),
      jurisdiction: plan.jurisdiction,
      safety: mergeSafety(safety, guidance.safetySignals),
      overview: guidance.overview,
      actions: guidance.actions,
      questions: guidance.questions,
      sources: keptSources,
      claims: keptClaims,
      coverage:
        country && keptClaims.some((c) => c.status === "verified")
          ? "official"
          : "general",
      limitations: guidance.limitations,
    };
    await store.savePlan(
      incidentId,
      version,
      content,
      {
        model: deps.models.plan,
        researchModel: country ? deps.models.research : null,
        inputTokens: composed.usage.inputTokens,
        outputTokens: composed.usage.outputTokens,
      },
      now.toISOString(),
    );
    await store.saveAnswers(incidentId, version, answers);
    await store.setPlanStatus(
      incidentId,
      version,
      { status: "ready", stage: null, failure: null },
      now.toISOString(),
    );
    return { actions: content.actions.length, claims: keptClaims.length };
  });

  return { outcome: "ready", ...counts };
}
