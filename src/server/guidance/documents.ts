import type { AppLanguage } from "@/i18n/languages";
import {
  BLOCK_BASES,
  GUIDANCE_SCHEMA_VERSION,
  type BlockBasis,
  type ChecklistItem,
  type Claim,
  type DocumentBlock,
  type DocumentContent,
  type DocumentKind,
  type DocumentSection,
  type GuidanceAnswer,
  type GuidanceContent,
  type MissingField,
} from "@/lib/guidance/model";
import type { ReportContent } from "@/lib/reports/model";
import type { Usage } from "@/server/gemini";
import type { GuidanceStore } from "@/server/guidance/store";
import { matchable } from "@/server/guidance/verify";
import type { IncidentStore } from "@/server/incidents/store";

// Step 7 documents. Checklists are built here from the report, the plan
// and the checked claims, with no AI: nothing on them is invented, and an
// item is "required" only when a verified official claim says so. The
// statement, the timeline and the complaint draft are written by the model
// from the report alone, then checked:
// - each paragraph says where it comes from (observed / the person /
//   interpretation / uncertain); "observed" must cite real observations;
// - times come from the report's own timeline, never from the model;
// - a number in the text must appear in the report or the person's words
//   (no invented plates, amounts, dates or article numbers).
// Missing details are listed for the person to fill, never guessed.

export const AI_DOCUMENTS = new Set<DocumentKind>([
  "statement",
  "timeline",
  "complaint",
]);

const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: "English",
  fr: "French",
  ar: "Modern Standard Arabic",
  ary: "Moroccan Darija in Arabic script",
};

// --- checklists (no AI) -----------------------------------------------------

const REQUIRED_KINDS = new Set<Claim["kind"]>(["document", "deadline", "procedure"]);

function claimItems(claims: Claim[], topics: Claim["topic"][]): ChecklistItem[] {
  return claims
    .filter((c) => topics.includes(c.topic) && REQUIRED_KINDS.has(c.kind))
    .filter((c) => c.status !== "could_not_verify")
    .map((c) => ({
      id: `claim.${c.id}`,
      label: c.statement,
      // Only a verified official claim can make something required.
      group: c.status === "verified" ? "required_verified" : "to_confirm",
      checked: false,
      claimId: c.id,
      evidenceId: null,
    }));
}

export function buildChecklist(
  kind: "evidence_checklist" | "insurance_checklist",
  report: ReportContent,
  plan: GuidanceContent | null,
  now: Date,
  previous: DocumentContent | null,
): DocumentContent {
  const attached: ChecklistItem[] = report.evidence.map((e) => ({
    id: `evidence.${e.evidenceId}`,
    // The app shows "Video 1" in its language; this is for exports.
    label: `${e.kind} ${e.index}`,
    group: "attached",
    checked: true,
    claimId: null,
    evidenceId: e.evidenceId,
  }));
  const missing: ChecklistItem[] = report.missingInformation.map((m, i) => ({
    id: `missing.${i}`,
    label: m,
    group: "missing",
    checked: false,
    claimId: null,
    evidenceId: null,
  }));
  const topics: Claim["topic"][] =
    kind === "insurance_checklist" ? ["insurance_preparation"] : ["official_report"];
  const needsFrom =
    kind === "insurance_checklist"
      ? ["insurance_preparation"]
      : ["preserve_evidence", "official_report"];
  const useful: ChecklistItem[] = (plan?.actions ?? [])
    .filter((a) => needsFrom.includes(a.type))
    .flatMap((a) => a.needs)
    .filter((n, i, all) => all.indexOf(n) === i)
    .map((n, i) => ({
      id: `useful.${i}`,
      label: n,
      group: "useful",
      checked: false,
      claimId: null,
      evidenceId: null,
    }));
  const claims = plan?.claims ?? [];
  const required = claimItems(claims, topics);
  const usedClaims = claims.filter((c) => required.some((i) => i.claimId === c.id));

  // Ticks the person already made survive a rebuild.
  const ticked = new Map(previous?.items.map((i) => [i.id, i.checked]) ?? []);
  const items = [...attached, ...required, ...useful, ...missing].map((i) =>
    ticked.has(i.id) ? { ...i, checked: ticked.get(i.id)! } : i,
  );

  return {
    schemaVersion: GUIDANCE_SCHEMA_VERSION,
    kind,
    language: plan?.language ?? report.language,
    reportVersion: report.version,
    generatedAt: now.toISOString(),
    title: "",
    sections: [],
    missingFields: [],
    items,
    claims: usedClaims,
    sources: (plan?.sources ?? []).filter((s) =>
      usedClaims.some((c) => c.sourceId === s.id),
    ),
  };
}

// --- written documents (AI) ---------------------------------------------------

const PURPOSE: Record<"statement" | "timeline" | "complaint", string> = {
  statement:
    "A factual statement of what happened, in chronological order, written in the first person for the person to sign after review. Sections: what happened (chronological), what the recordings show, what remains uncertain.",
  timeline:
    "A chronological summary: one short paragraph per moment, in time order, from the report's timeline. Sections: before, during, after (only those that apply), then what remains uncertain.",
  complaint:
    "A draft complaint letter the person may adapt and give to the competent authority. It is a general draft, not an official form: no legal qualifications, no statute or article references, no demands beyond asking that the facts be recorded and examined. Sections: addressee placeholder, facts (chronological), evidence available, request.",
};

export function documentInstruction(
  kind: "statement" | "timeline" | "complaint",
  language: AppLanguage,
) {
  return `You prepare a document from a validated incident report, for the person to review and edit. Write in ${LANGUAGE_NAMES[language]}.
Purpose: ${PURPOSE[kind]}
Rules:
- Use only facts from the report and the person's own words. Never invent names, dates, times, places, plates, amounts, witnesses, dialogue, causes, allegations or legal conclusions.
- Each block is one short paragraph with a basis: "observed" (seen or heard in the evidence: list the observation ids it relies on), "user_provided" (the person's own account or answers), "interpretation" (a possible explanation, worded as possible), "uncertain" (something unknown or unclear).
- Don't write times or dates in the text: the app adds them from the report's timeline using observationIds.
- Write no number that isn't in the report.
- When a detail the document needs is missing (a name, an address, the addressee, a vehicle plate), write "[…]" where it goes and add it to missingFields with a short label. Don't ask for what the report already has.
- Never decide guilt, fault or responsibility.
- Call the person's phone or tablet their "device" (never "phone"), except for phone calls and phone numbers.
- title: a short document title.`;
}

export function documentPrompt(input: {
  report: ReportContent;
  extra: MissingField[];
  /** Answers to the plan's questions: already said, never asked again. */
  planAnswers?: GuidanceAnswer[];
}) {
  const { report } = input;
  const at = new Map(
    report.timeline
      .filter((t) => t.kind === "observation")
      .map((t) => [(t as { observationId: string }).observationId, t.at]),
  );
  const observations = report.observations.map(
    (o) =>
      `- [${o.id}] ${o.basis}${at.get(o.id) ? `, at ${at.get(o.id)}` : ""}${o.timing === "approximate" ? " (approximate)" : ""}: ${o.description}${o.quote ? ` — heard: "${o.quote.original}"${o.quote.translation ? ` (${o.quote.translation})` : ""}` : ""}${o.visibleText ? ` — visible text: "${o.visibleText}"` : ""}`,
  );
  const answered = input.extra.filter((f) => f.answer?.trim());
  return [
    "REPORT",
    `Category: ${report.category.value}`,
    `Summary: ${report.summary}`,
    `Observations (id, basis, time when known):\n${observations.join("\n")}`,
    report.userProvided.description
      ? `The person's own words: ${report.userProvided.description}`
      : null,
    report.userProvided.accountSummary
      ? `The person's account, restated: ${report.userProvided.accountSummary}`
      : null,
    report.userProvided.answers.length
      ? `The person's answers:\n${report.userProvided.answers.map((a) => `- ${a.question} → ${a.answer}`).join("\n")}`
      : null,
    input.planAnswers?.length
      ? `The person's answers to the guidance questions:\n${input.planAnswers.map((a) => `- ${a.question} → ${a.answer}`).join("\n")}`
      : null,
    answered.length
      ? `Details the person added for this document:\n${answered.map((f) => `- ${f.label}: ${f.answer}`).join("\n")}`
      : null,
    report.interpretations.length
      ? `Possible explanations:\n${report.interpretations.map((i) => `- ${i.statement}`).join("\n")}`
      : null,
    report.missingInformation.length
      ? `Still unknown:\n${report.missingInformation.map((m) => `- ${m}`).join("\n")}`
      : null,
    `Evidence: ${report.evidence.map((e) => `${e.kind} ${e.index}`).join(", ")}`,
  ]
    .filter((x) => x !== null)
    .join("\n");
}

export const DOCUMENT_RESPONSE_SCHEMA = {
  type: "object",
  required: ["title", "sections", "missingFields"],
  properties: {
    title: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        required: ["heading", "blocks"],
        properties: {
          heading: { type: "string" },
          blocks: {
            type: "array",
            items: {
              type: "object",
              required: ["text", "basis", "observationIds"],
              properties: {
                text: { type: "string" },
                basis: { type: "string", enum: BLOCK_BASES },
                observationIds: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      },
    },
    missingFields: {
      type: "array",
      items: {
        type: "object",
        required: ["label"],
        properties: { label: { type: "string" } },
      },
    },
  },
} as const;

export class InvalidDocument extends Error {
  constructor(reason: string) {
    super(`Invalid document output: ${reason}`);
    this.name = "InvalidDocument";
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Numbers that the document may repeat: those in its sources. */
function knownNumbers(
  report: ReportContent,
  extra: MissingField[],
  answers: GuidanceAnswer[],
) {
  const text = matchable(
    JSON.stringify(report) +
      " " +
      extra.map((f) => f.answer ?? "").join(" ") +
      " " +
      answers.map((a) => a.answer).join(" "),
  );
  return new Set(text.match(/\d+/g) ?? []);
}

export function validateDocument(
  raw: unknown,
  input: {
    kind: "statement" | "timeline" | "complaint";
    report: ReportContent;
    language: AppLanguage;
    extra: MissingField[];
    planAnswers?: GuidanceAnswer[];
    now: Date;
  },
): DocumentContent {
  if (!isObject(raw)) throw new InvalidDocument("not an object");
  const { report } = input;
  const observations = new Map(report.observations.map((o) => [o.id, o]));
  const at = new Map(
    report.timeline
      .filter((t) => t.kind === "observation")
      .map((t) => [(t as { observationId: string }).observationId, t.at]),
  );
  const planAnswers = input.planAnswers ?? [];
  const numbers = knownNumbers(report, input.extra, planAnswers);
  const hasAccount =
    planAnswers.length > 0 ||
    !!report.userProvided.description ||
    !!report.userProvided.accountSummary ||
    report.userProvided.answers.length > 0 ||
    input.extra.some((f) => f.answer?.trim());

  const checkNumbers = (text: string) => {
    for (const n of matchable(text).match(/\d+/g) ?? []) {
      if (!numbers.has(n)) throw new InvalidDocument("number not in report");
    }
  };

  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "";
  if (!title) throw new InvalidDocument("title missing");
  checkNumbers(title);

  if (!Array.isArray(raw.sections) || raw.sections.length === 0) {
    throw new InvalidDocument("no sections");
  }
  let blockCount = 0;
  const sections: DocumentSection[] = raw.sections.slice(0, 8).map((s, si) => {
    if (!isObject(s) || typeof s.heading !== "string" || !Array.isArray(s.blocks)) {
      throw new InvalidDocument("bad section");
    }
    checkNumbers(s.heading);
    const blocks: DocumentBlock[] = [];
    for (const b of s.blocks.slice(0, 20)) {
      if (!isObject(b) || typeof b.text !== "string" || !b.text.trim()) continue;
      if (!BLOCK_BASES.includes(b.basis as BlockBasis)) {
        throw new InvalidDocument("unknown basis");
      }
      const text = b.text.trim().slice(0, 1200);
      checkNumbers(text);
      const ids = (Array.isArray(b.observationIds) ? b.observationIds : []).filter(
        (id, i, all): id is string =>
          typeof id === "string" && observations.has(id) && all.indexOf(id) === i,
      );
      let basis = b.basis as BlockBasis;
      // "Observed" needs an observation that was actually observed.
      if (
        basis === "observed" &&
        !ids.some((id) => observations.get(id)!.basis === "observed")
      ) {
        basis = "uncertain";
      }
      if (basis === "user_provided" && !hasAccount) basis = "uncertain";
      const times = ids
        .map((id) => at.get(id))
        .filter((t): t is string => !!t)
        .sort();
      blocks.push({
        id: `b${si + 1}.${blocks.length + 1}`,
        text,
        basis,
        at: times[0] ?? null,
        approximate: ids.some((id) => observations.get(id)!.timing !== "word"),
        observationIds: ids,
        evidenceIds: [
          ...new Set(
            ids
              .map((id) => observations.get(id)!.evidenceId)
              .filter((e): e is string => !!e),
          ),
        ],
        edited: false,
      });
    }
    blockCount += blocks.length;
    return { id: `s${si + 1}`, heading: s.heading.trim().slice(0, 120), blocks };
  });
  if (blockCount === 0) throw new InvalidDocument("empty");

  const previous = new Map(input.extra.map((f) => [f.label, f.answer]));
  const missingFields: MissingField[] = (
    Array.isArray(raw.missingFields) ? raw.missingFields : []
  )
    .filter((f): f is { label: string } => isObject(f) && typeof f.label === "string")
    .map((f) => f.label.trim().slice(0, 120))
    .filter((label, i, all) => label && all.indexOf(label) === i)
    .slice(0, 10)
    .map((label, i) => ({ id: `f${i + 1}`, label, answer: previous.get(label) ?? null }));

  return {
    schemaVersion: GUIDANCE_SCHEMA_VERSION,
    kind: input.kind,
    language: input.language,
    reportVersion: report.version,
    generatedAt: input.now.toISOString(),
    title,
    sections,
    missingFields,
    items: [],
    claims: [],
    sources: [],
  };
}

// --- background generation ----------------------------------------------------

export type DocumentDeps = {
  store: GuidanceStore;
  incidents: Pick<IncidentStore, "getIncident" | "latestReport">;
  model: string;
  write(request: {
    systemInstruction: string;
    prompt: string;
  }): Promise<{ text: string; finishReason: string | null; usage: Usage }>;
  now(): Date;
};

export type DocumentEvent = {
  userId: string;
  incidentId: string;
  kind: "statement" | "timeline" | "complaint";
  generation: number;
  language: AppLanguage;
};

type StepRunner = <T>(id: string, fn: () => Promise<T>) => Promise<T>;

export async function runDocumentPipeline(
  event: DocumentEvent,
  run: StepRunner,
  deps: DocumentDeps,
): Promise<{ outcome: "ready" | "failed" | "skipped" }> {
  const { incidentId, kind, generation, language } = event;
  const loaded = await run("load", async () => {
    const incident = await deps.incidents.getIncident(incidentId);
    if (!incident || incident.userId !== event.userId || incident.status === "deleting") {
      return null;
    }
    const doc = await deps.store.getDocument(incidentId, kind);
    if (!doc || doc.generation !== generation || doc.status !== "generating") {
      return null;
    }
    const report = await deps.incidents.latestReport(incidentId);
    const plan = await deps.store.latestPlan(incidentId);
    return {
      report: report?.content ?? null,
      extra: doc.content?.missingFields ?? [],
      planAnswers: plan?.answers ?? [],
    };
  });
  if (!loaded) return { outcome: "skipped" };

  const fail = async (failure: "ai_unavailable" | "invalid_output" | "no_report") => {
    await run("mark-failed", () =>
      deps.store.saveDocument(
        incidentId,
        kind,
        generation,
        { status: "failed", failure },
        deps.now().toISOString(),
      ),
    );
    return { outcome: "failed" as const };
  };
  if (!loaded.report) return fail("no_report");
  const report = loaded.report;

  let written: { content: DocumentContent; usage: Usage };
  try {
    written = await run("write", async () => {
      const response = await deps.write({
        systemInstruction: documentInstruction(kind, language),
        prompt: documentPrompt({
          report,
          extra: loaded.extra,
          planAnswers: loaded.planAnswers,
        }),
      });
      if (response.finishReason && response.finishReason !== "STOP") {
        throw new InvalidDocument(`finish ${response.finishReason}`);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(response.text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
      } catch {
        throw new InvalidDocument("not JSON");
      }
      return {
        content: validateDocument(parsed, {
          kind,
          report,
          language,
          extra: loaded.extra,
          planAnswers: loaded.planAnswers,
          now: deps.now(),
        }),
        usage: response.usage,
      };
    });
  } catch (error) {
    return fail(
      /Invalid document output/.test(String((error as Error)?.message ?? error))
        ? "invalid_output"
        : "ai_unavailable",
    );
  }

  await run("save", () =>
    deps.store.saveDocument(
      incidentId,
      kind,
      generation,
      {
        status: "ready",
        content: written.content,
        failure: null,
        // A new draft needs a new review.
        reviewedAt: null,
        model: deps.model,
        inputTokens: written.usage.inputTokens,
        outputTokens: written.usage.outputTokens,
      },
      deps.now().toISOString(),
    ),
  );
  return { outcome: "ready" };
}
