// The first-launch journey's personal touch, written by a small OpenAI model
// from the answers the person tapped (fixed lists, never free text). Nothing
// is stored here or at OpenAI (`store: false`), and the app has a translated
// version of everything for when this fails.

import {
  parsePersonalized,
  PLAN_FEATURES,
  type Personalized,
  type PersonalizeRequest,
} from "@/lib/onboarding/model";
import type { AppLanguage } from "@/i18n/languages";
import { withAgentRun } from "@/server/ai-monitoring";
import { serverEnv } from "@/server/env";

// Tested in all four languages: gpt-5.4-nano and gpt-5-nano wrote broken
// Darija; gpt-5.4-mini was natural, and answers in about a second.
const DEFAULT_MODEL = "gpt-5.4-mini";
const TIMEOUT_MS = 7_500;

const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: "English",
  fr: "French, addressing the reader as \"vous\"",
  ar: "Modern Standard Arabic",
  ary: "Moroccan Darija in Arabic script, natural and everyday, not Modern Standard Arabic",
};

const INSTRUCTIONS = `You write the personal moments of a mobile app's first-launch flow. Chameleon AI helps people when something bad happens: it records evidence and then guides them.

What the app really does, and the only things you may mention:
- record: one tap to capture video, photo, voice or text; works offline, no account.
- seal: every recording gets the time, the place and a fingerprint that shows if it was edited.
- report: when the person asks, an AI report that keeps what the evidence shows apart from what is only possible.
- plan: next steps for the person's country, each checked against official pages.
- documents: a statement, timeline or complaint written from the evidence, as a PDF.
- nearby: nearby police and other help, with directions.
- emergency: the emergency numbers of the country, one tap away.
- fast_access: recording or calling from the lock screen, a widget or a shortcut.

Rules for every field:
- Write only in the requested language. Warm, calm, plain words, speaking to "you".
- You don't know the person's gender. In French use wordings that don't show one. In Arabic and Darija always use the masculine singular, the app's generic form, never the feminine.
- No digits at all, no phone numbers, no laws or articles, no statistics, no links, no brand names.
- Promise no outcome. It is guidance, not legal advice. Never say who is at fault.
- Never blame the person. Never advise confronting anyone. With harassment, be especially gentle and put safety first.
- Nothing graphic. If the person went through something recently, acknowledge it in a few kind words.

Fields:
- headline: at most eight words, about this person's readiness. Not a greeting.
- mirror: at most thirty words. Say back what they told you: what worries them and what feels hardest, so they feel heard.
- plan: exactly three different steps for the main worry only, in the order they would happen. With an accident, harassment or a theft, the first step uses the emergency feature. title: at most six words, starting with a verb. detail: at most sixteen words, on how the app helps with this step.
- practice: a short example report about one imagined, ordinary scene of the main worry only, never mixing in another worry. It stays general: no names, places, times or amounts.
  - observed: two facts a short video or photo could show, at most ten words each.
  - possible: one possible explanation, clearly hedged, at most twelve words.
  - question: one yes-or-no question the AI would ask to fill a gap, at most twelve words.
  - ifYes, ifNo: the one sentence each answer adds to the report, at most twelve words each.`;

const STRING = { type: "string" } as const;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "mirror", "plan", "practice"],
  properties: {
    headline: STRING,
    mirror: STRING,
    plan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["feature", "title", "detail"],
        properties: {
          feature: { type: "string", enum: PLAN_FEATURES },
          title: STRING,
          detail: STRING,
        },
      },
    },
    practice: {
      type: "object",
      additionalProperties: false,
      required: ["observed", "possible", "question", "ifYes", "ifNo"],
      properties: {
        observed: { type: "array", items: STRING },
        possible: STRING,
        question: STRING,
        ifYes: STRING,
        ifNo: STRING,
      },
    },
  },
} as const;

const HARDEST_MEANING: Record<PersonalizeRequest["hardest"], string> = {
  what_to_do: "knowing what to do first",
  proof: "proving what happened",
  rights: "knowing where they stand",
  calm: "staying calm",
  paperwork: "the paperwork",
};

const HISTORY_MEANING: Record<PersonalizeRequest["history"], string> = {
  recent: "this happened to them recently",
  past: "this happened to them a while ago",
  never: "it has not happened to them, they want to be ready",
};

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

type ResponsesApiResult = {
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  error?: { message?: string };
};

export function personalizeModel() {
  return process.env.OPENAI_ONBOARDING_MODEL?.trim() || DEFAULT_MODEL;
}

/** Null when the AI's answer breaks a rule; throws when it can't be reached. */
export async function writePersonalization(
  request: PersonalizeRequest,
): Promise<Personalized | null> {
  const model = personalizeModel();
  const apiKey = serverEnv("OPENAI_API_KEY");
  const input = [
    `Language: ${LANGUAGE_NAMES[request.language]}.`,
    `Main worry: ${request.worries[0].replace("_", " ")}.`,
    `Everything that worries them: ${request.worries.map((w) => w.replace("_", " ")).join(", ")}.`,
    `What feels hardest: ${HARDEST_MEANING[request.hardest]}.`,
    `Their experience: ${HISTORY_MEANING[request.history]}.`,
    request.country ? `Their country: ${countryNames.of(request.country)}.` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return withAgentRun("onboarding-personalize", { model, system: "openai" }, async () => {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model,
        ...(model.startsWith("gpt-5") ? { reasoning: { effort: "none" } } : {}),
        instructions: INSTRUCTIONS,
        input,
        max_output_tokens: 1200,
        text: {
          format: { type: "json_schema", name: "personal_journey", strict: true, schema: SCHEMA },
        },
        store: false,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as ResponsesApiResult;
    if (!response.ok) {
      throw new Error(`OpenAI ${response.status}: ${body.error?.message ?? "no details"}`);
    }
    const text = body.output
      ?.find((item) => item.type === "message")
      ?.content?.find((part) => part.type === "output_text")?.text;
    if (!text) return null;
    return parsePersonalized(JSON.parse(text));
  });
}
