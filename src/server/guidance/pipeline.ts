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
import type {
  ResearchRequest,
  ResearchResult,
} from "@/server/guidance/research";
import type { GuidanceStore } from "@/server/guidance/store";
import {
  InvalidGuidance,
  parseModelJson,
  validateGuidance,
} from "@/server/guidance/validate";
import {
  flagConflictingDeadlines,
  verifyClaims,
  type PageFetcher,
} from "@/server/guidance/verify";
import type { IncidentStore } from "@/server/incidents/store";

// Step 6 in the background, from a requested plan to a stored one:
//
//   load → safety (rules, no AI) → live research per topic (Google Search
//   through Gemini, for this incident's jurisdiction; each claim checked
//   against its page; a second round when nothing official was found)
//        → compose (one text-only model call) → validate → save
//
// Research is never stored or reused: every plan searches again, and only
// the claims the plan cites are kept, inside the plan. Each stage is a
// step: Inngest retries it and never re-runs one that finished. A failed
// search makes the plan general, not failed; a failed plan keeps the
// previous one on screen. The report is never changed.

export type StepRunner = <T>(id: string, fn: () => Promise<T>) => Promise<T>;

export type GuidanceDeps = {
  store: GuidanceStore;
  incidents: Pick<IncidentStore, "getIncident" | "latestReport">;
  models: { plan: string; research: string };
  /** One live search round (research.ts). */
  research(request: ResearchRequest): Promise<ResearchResult>;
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

const MAX_TOPICS = 3;
/** Searches per topic: one, and one more when nothing official was found. */
export const MAX_ROUNDS = 2;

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

export type TopicResearch = {
  sources: SourceRecord[];
  claims: Claim[];
  /** At least one round really searched the web. */
  searched: boolean;
  rounds: number;
  queries: number;
  jurisdictionGap: string | null;
  usage: Usage;
};

/**
 * What the next round should fix, in the model's terms. Only our own
 * findings and the links it gave: page text never goes back to the model.
 */
export function roundFeedback(
  result: ResearchResult,
  checked: { sources: SourceRecord[]; claims: Claim[]; ungrounded: number },
  countryLabel: string,
): string[] {
  if (result.queries.length === 0) {
    return ["No web search was run. Search the web this time; never answer from memory."];
  }
  const notes: string[] = [];
  if (checked.ungrounded > 0) {
    notes.push("Some links were not among the pages this search returned or read: cite only pages you found and read now.");
  }
  const byId = new Map(checked.sources.map((s) => [s.id, s]));
  for (const c of checked.claims) {
    const url = byId.get(c.sourceId)?.url;
    if (!url) continue;
    if (c.status === "could_not_verify") {
      notes.push(`The passage quoted from ${url} is not on that page: quote it word for word, or use another page.`);
    } else if (c.status === "source_unavailable") {
      notes.push(`${url} could not be opened: find another official page.`);
    }
  }
  if (!checked.claims.some((c) => c.status === "verified")) {
    notes.push(`No official source of ${countryLabel} confirmed a rule or procedure in force. Look for the competent authority's own site, a regulator, or the official legal publication.`);
  }
  return [...new Set(notes)].slice(0, 6);
}

/**
 * Live research for one topic, checked; never cached. Each round is its own
 * step: shorter requests, and a retry never repeats a finished round.
 */
export async function researchLive(
  base: Omit<ResearchRequest, "topic" | "feedback">,
  topic: ActionType,
  deps: Pick<GuidanceDeps, "research" | "fetchPage" | "now">,
  run: StepRunner = (_id, fn) => fn(),
): Promise<TopicResearch> {
  const country = base.jurisdiction.country;
  const label = countryName(country, "en") ?? country;
  const out: TopicResearch = {
    sources: [],
    claims: [],
    searched: false,
    rounds: 0,
    queries: 0,
    jurisdictionGap: null,
    usage: { inputTokens: 0, outputTokens: 0 },
  };
  const seen = new Set<string>();
  let feedback: string[] | null = null;

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const asked = feedback;
    const { result, checked } = await run(`sources-${topic}-r${round}`, async () => {
      const result = await deps.research({ ...base, topic, feedback: asked });
      // No search, no live information: the answer is thrown away.
      const checked =
        result.queries.length > 0
          ? await verifyClaims(
              result.claims,
              { country, topic, now: deps.now(), groundedHosts: result.groundedHosts },
              deps.fetchPage,
            )
          : { sources: [], claims: [], ungrounded: 0 };
      return { result, checked };
    });
    out.rounds = round;
    out.queries += result.queries.length;
    out.usage.inputTokens += result.usage.inputTokens;
    out.usage.outputTokens += result.usage.outputTokens;
    const searched = result.queries.length > 0;
    if (searched) {
      out.searched = true;
      out.jurisdictionGap ??= result.jurisdictionGap;
      const prefix = `${topic}.r${round}`;
      const ids = new Map<string, string>();
      for (const c of checked.claims) {
        const source = checked.sources.find((s) => s.id === c.sourceId)!;
        const key = `${source.url}|${c.quote}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!ids.has(source.id)) {
          const id = `${prefix}.${source.id}`;
          ids.set(source.id, id);
          if (!out.sources.some((s) => s.url === source.url)) {
            out.sources.push({ ...source, id });
          } else {
            ids.set(source.id, out.sources.find((s) => s.url === source.url)!.id);
          }
        }
        out.claims.push({
          ...c,
          id: `${prefix}.${c.id.split(".").pop()}`,
          sourceId: ids.get(source.id)!,
        });
      }
    }
    if (out.claims.some((c) => c.status === "verified")) break;
    feedback = roundFeedback(result, checked, label);
  }
  flagConflictingDeadlines(out.claims);
  return out;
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
    const facts = { city: incident.city, occurredAt: incident.occurredAt };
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
    return { plan, report: report?.content ?? null, answers, progress, facts };
  });
  if ("skip" in loaded) return { outcome: "skipped", reason: loaded.skip! };
  const { plan, report, answers, progress, facts } = loaded;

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

  // Live research, one topic at a time in parallel. No country: none.
  let researchFailed = false;
  const found: TopicResearch[] = [];
  if (country) {
    const base: Omit<ResearchRequest, "topic" | "feedback"> = {
      category,
      language,
      jurisdiction: {
        country,
        city: facts.city,
        uncertain: plan.jurisdiction.uncertain,
      },
      occurredOn: facts.occurredAt?.slice(0, 10) ?? null,
      situation: report.summary,
      facts: answers.map((a) => ({ question: a.question, answer: a.answer })),
    };
    const results = await Promise.all(
      researchTopics(category).map(async (topic) => {
        try {
          return await researchLive(base, topic, deps, run);
        } catch {
          return null;
        }
      }),
    );
    for (const entry of results) {
      if (!entry || !entry.searched) researchFailed = true;
      if (entry) found.push(entry);
    }
  }
  const sources = found.flatMap((f) => f.sources);
  const claims = found.flatMap((f) => f.claims);
  const jurisdictionGaps = [
    ...new Set(found.map((f) => f.jurisdictionGap).filter((g) => g !== null)),
  ];
  const researchUsage = found.reduce(
    (sum, f) => ({
      inputTokens: sum.inputTokens + f.usage.inputTokens,
      outputTokens: sum.outputTokens + f.usage.outputTokens,
    }),
    { inputTokens: 0, outputTokens: 0 },
  );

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
          jurisdictionGaps,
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
        inputTokens: composed.usage.inputTokens + researchUsage.inputTokens,
        outputTokens: composed.usage.outputTokens + researchUsage.outputTokens,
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
