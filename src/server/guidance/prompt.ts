import type { AppLanguage } from "@/i18n/languages";
import {
  ACTION_SPECS,
  ACTION_TYPES,
  PLACE_CATEGORIES,
  PRIORITIES,
  SAFETY_SIGNALS,
  type ActionProgress,
  type ActionType,
  type Claim,
  type GuidanceAnswer,
  type Jurisdiction,
  type Safety,
} from "@/lib/guidance/model";
import type { ReportContent } from "@/lib/reports/model";

// The plan prompt (Step 6). Text only, built from the validated report: the
// media and the incident's exact place never go to the model again. The
// model chooses and words actions from a fixed catalog; it gets the
// checked official claims by id and must not add procedural details of its
// own (validate.ts rejects numbers, links and phone numbers in its text).

const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: "English",
  fr: "French",
  ar: "Modern Standard Arabic",
  ary: "Moroccan Darija in Arabic script (natural, everyday Darija, not MSA)",
};

const CATALOG: Record<ActionType, string> = {
  medical_care:
    "Get checked by a doctor, clinic or hospital after an injury, pain or physical harm.",
  preserve_evidence:
    "Keep the original recordings safe and unchanged, and review in the app which evidence exists and what is missing (in-app evidence checklist).",
  record_details:
    "Add facts that are still missing and change what to do (answering the plan's questions in the app).",
  official_report:
    "Report the incident to the competent authority (police, gendarmerie, prosecutor or administration), when the situation calls for it.",
  insurance_preparation:
    "Prepare what an insurer will ask for to declare the incident (in-app checklist). Only when insured property, vehicles or people are involved.",
  factual_statement:
    "Prepare a factual statement of what happened, from the report (in-app document to review and edit).",
  timeline_summary:
    "Prepare a chronological summary of the incident (in-app document).",
  complaint_draft:
    "Prepare a draft complaint letter for the person to review (in-app document; never an official form).",
  contact_professional:
    "Consult a qualified professional (lawyer, mediator) when the situation is legally complex, disputed or serious.",
  contact_bank:
    "Contact the bank or payment provider to block cards or dispute payments (fraud, stolen cards or phone with banking apps).",
  consular_help:
    "Contact one's consulate. Only if the person said they are a foreign national or lost a passport abroad.",
  administrative_procedure:
    "Official administrative steps such as replacing stolen or lost identity or vehicle documents.",
};

export function systemInstruction(language: AppLanguage) {
  return `You are Chameleon AI's guidance planner. A person recorded an incident and has a validated report. You turn it into a short, calm plan of next actions.

Write every text field in ${LANGUAGE_NAMES[language]}. Speak to the person directly ("you"), plainly and briefly.

Rules:
1. Choose only actions that fit this incident and this person, from the catalog. Prefer 3 to 6 actions. Never add an action because it is usually done; skip what doesn't apply (no injury: no medical action; nothing insured involved: no insurance action; not a crime and no authority needed: no official report).
2. Priorities: "urgent" only for physical safety or harm that needs care now; "high" for what should be done first; "normal" for what follows; "optional" for what may help.
3. Never invent procedural details: no deadlines, durations, fees, article numbers, phone numbers, addresses, office names, website addresses or "mandatory" documents. Do not write any number or digit in any text field. Official requirements are given to you as CHECKED CLAIMS: refer to them only by putting their ids in claimIds, and do not restate them in your text.
4. "needs" lists things generally useful to have ready (an ID card, the recordings, names of witnesses if known). Never say they are required.
5. Never decide guilt, fault or who is responsible. Never encourage confronting anyone, following someone, going back to an unsafe place, or collecting more evidence at personal risk.
6. If a missing fact changes what to do (for example whether someone was injured, whether a vehicle was insured, or where it happened), ask it in "questions". When MISSING JURISDICTION is given, one of the questions must ask exactly that (for example the state or province where it happened), unless the person already answered it (at most three, short, answerable in one line) and put the question id in questionIds of the actions it affects. Don't ask what the report already answers or what the person already answered.
7. dependsOn: only when an action truly needs another finished first. alternativeTo: when either of two actions is enough.
8. placeCategories: kinds of places that could help with that action, chosen from the categories allowed for it. Empty when no place is needed.
9. Actions the person already finished stay in the plan only if something about them still matters.
10. safetySignals: physical danger indicated by the report (injury, weapon, fire, threat, assault). Empty if none.
11. overview: one or two sentences on where things stand and what matters first.
12. limitations: what this plan cannot know (for example, no official source was found, or official sources disagree or need confirming). Keep it short. Never present general suggestions as official requirements.
13. Call the person's phone or tablet their "device" (never "phone"), except for phone calls and phone numbers.`;
}

const line = (label: string, value: string | null | undefined) =>
  value ? `${label}: ${value}` : null;

export function buildPrompt(input: {
  report: ReportContent;
  jurisdiction: Jurisdiction;
  countryName: string | null;
  safety: Safety;
  answers: GuidanceAnswer[];
  progress: ActionProgress[];
  candidates: ActionType[];
  claims: Claim[];
  researchFailed: boolean;
  /** Smaller jurisdictions the rules depend on, unknown (research). */
  jurisdictionGaps?: string[];
}): string {
  const { report } = input;
  const j = input.jurisdiction;
  const jurisdiction =
    j.country && input.countryName
      ? `${input.countryName} (${j.country}), ${
          j.basis === "person_confirmed"
            ? "confirmed by the person"
            : j.uncertain
              ? "a best guess from the person's connection or device settings"
              : "where the device was when the incident was sent"
        }`
      : "unknown: give no country-specific procedure";

  const observed = report.observations
    .filter((o) => o.basis === "observed")
    .slice(0, 25)
    .map((o) => `- ${o.description}${o.quote ? ` (heard: "${o.quote.translation ?? o.quote.original}")` : ""}`);
  const kinds = report.evidence.reduce<Record<string, number>>((acc, e) => {
    acc[e.kind] = (acc[e.kind] ?? 0) + 1;
    return acc;
  }, {});
  const done = input.progress
    .filter((p) => p.status !== "in_progress")
    .map((p) => `- ${p.actionType}: ${p.status === "completed" ? "done" : "not applicable"}${p.markedBy === "person" ? " (said by the person)" : ""}`);

  const catalog = ACTION_TYPES.map(
    (type) =>
      `- ${type}${input.candidates.includes(type) ? " (usual for this category)" : ""}: ${CATALOG[type]} Places allowed: ${ACTION_SPECS[type].places.join(", ") || "none"}.`,
  );
  const claims = input.claims
    .filter((c) => c.status !== "could_not_verify")
    .map((c) => `- [${c.id}] topic ${c.topic}, ${c.kind}, ${c.status}${c.note ? ` (${c.note})` : ""}: ${c.statement}`);
  const gaps = input.jurisdictionGaps ?? [];

  return [
    "INCIDENT REPORT (validated)",
    line(
      "Category",
      `${report.category.value} (confidence ${report.category.confidence})`,
    ),
    line("Jurisdiction", jurisdiction),
    line("Summary", report.summary),
    observed.length ? `Observed in the evidence:\n${observed.join("\n")}` : null,
    line("The person's own words", report.userProvided.description),
    line("The person's account, restated", report.userProvided.accountSummary),
    report.userProvided.answers.length
      ? `The person's answers:\n${report.userProvided.answers.map((a) => `- ${a.question} → ${a.answer}`).join("\n")}`
      : null,
    report.userProvided.conflicts.length
      ? `Where the account and the evidence differ:\n${report.userProvided.conflicts.map((c) => `- ${c}`).join("\n")}`
      : null,
    report.interpretations.length
      ? `Possible explanations (not findings):\n${report.interpretations.map((i) => `- ${i.statement}`).join("\n")}`
      : null,
    report.missingInformation.length
      ? `Missing information:\n${report.missingInformation.map((m) => `- ${m}`).join("\n")}`
      : null,
    line(
      "Evidence attached",
      Object.entries(kinds)
        .map(([k, n]) => `${n} ${k}`)
        .join(", "),
    ),
    line(
      "Safety signals found by rules",
      input.safety.signals.join(", ") || "none",
    ),
    input.answers.length
      ? `Answers to earlier plan questions:\n${input.answers.map((a) => `- ${a.question} → ${a.answer}`).join("\n")}`
      : null,
    done.length ? `Already handled:\n${done.join("\n")}` : null,
    "",
    "ACTION CATALOG",
    ...catalog,
    "",
    "CHECKED CLAIMS (researched live on the web now and checked against their pages; verified = official and in force, general = not an official source, requires_confirmation = see the note)",
    claims.length
      ? claims.join("\n")
      : input.researchFailed
        ? "- none: the live search for official sources failed this time."
        : j.country
          ? "- none: no reliable official source was found. Say so in limitations."
          : "- none: the country is unknown.",
    gaps.length
      ? `\nMISSING JURISDICTION (the rules depend on it): ${gaps.join("; ")}`
      : null,
  ]
    .filter((x) => x !== null)
    .join("\n");
}

const strings = { type: "array", items: { type: "string" } } as const;

export const GUIDANCE_RESPONSE_SCHEMA = {
  type: "object",
  required: ["overview", "safetySignals", "actions", "questions", "limitations"],
  properties: {
    overview: { type: "string" },
    safetySignals: {
      type: "array",
      items: { type: "string", enum: SAFETY_SIGNALS },
    },
    actions: {
      type: "array",
      items: {
        type: "object",
        required: [
          "type",
          "priority",
          "title",
          "what",
          "why",
          "steps",
          "needs",
          "placeCategories",
          "claimIds",
          "dependsOn",
          "alternativeTo",
          "questionIds",
          "limitations",
        ],
        properties: {
          type: { type: "string", enum: ACTION_TYPES },
          priority: { type: "string", enum: PRIORITIES },
          title: { type: "string" },
          what: { type: "string" },
          why: { type: "string" },
          steps: strings,
          needs: strings,
          placeCategories: {
            type: "array",
            items: { type: "string", enum: PLACE_CATEGORIES },
          },
          claimIds: strings,
          dependsOn: {
            type: "array",
            items: { type: "string", enum: ACTION_TYPES },
          },
          alternativeTo: {
            type: ["string", "null"],
            enum: [...ACTION_TYPES, null],
          },
          questionIds: strings,
          limitations: strings,
        },
      },
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "question"],
        properties: { id: { type: "string" }, question: { type: "string" } },
      },
    },
    limitations: strings,
  },
} as const;
