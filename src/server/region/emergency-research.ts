// Finds a country's emergency numbers with an OpenAI web search.
//
// A wrong number is worse than none, so a single answer is never trusted:
// the Inngest function runs two independent searches and keeps only the
// numbers both found (see agreedNumbers). Each answer is also held to a
// strict JSON schema, digits only, and must cite at least one web page.
// Until something is agreed, the app keeps showing 112.

import { NonRetriableError } from "inngest";

import {
  EMERGENCY_NUMBER_PATTERN,
  RESEARCHED_SERVICES,
  type EmergencyNumber,
} from "@/lib/emergency";
import { withAgentRun } from "@/server/ai-monitoring";
import { serverEnv } from "@/server/env";

// Tested against gpt-4.1-mini (fast, but invented numbers to fill services)
// and gpt-5-nano (unformatted answers): gpt-5-mini was accurate and stable.
const DEFAULT_MODEL = "gpt-5-mini";
const TIMEOUT_MS = 90_000;
const MAX_SOURCES = 8;

export function researchModel() {
  return process.env.OPENAI_EMERGENCY_MODEL?.trim() || DEFAULT_MODEL;
}

const INSTRUCTIONS = `You look up the official emergency telephone numbers that a person physically in a given country dials from a mobile phone.
Rules:
- Search the web. Prefer official government, regulator or emergency-service websites; use embassy or travel-advice pages only to confirm.
- Return only numbers you found stated by a source. Never guess, never fill a service that has no dedicated number in that country.
- Services: "general" = a single number for all emergencies (such as 112 or 911); "police"; "gendarmerie" = a separate national gendarmerie or rural police number (only if the country has one with its own number); "ambulance" = medical emergencies; "fire" = fire and rescue.
- One number per service: the main number dialled for an emergency. Digits only, no spaces or notes.
- sources: the URLs of the pages you used.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["country_code", "numbers", "sources"],
  properties: {
    country_code: { type: "string" },
    numbers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["service", "number"],
        properties: {
          service: { type: "string", enum: RESEARCHED_SERVICES },
          number: { type: "string", pattern: "^[0-9]{2,6}$" },
        },
      },
    },
    sources: { type: "array", items: { type: "string" } },
  },
} as const;

export type SearchAnswer = { numbers: EmergencyNumber[]; sources: string[] };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

/** A cited page, without tracking parameters; null if not a web URL. */
function cleanSource(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Models sometimes wrap URLs in markdown: keep the first http(s) URL.
  const match = value.match(/https?:\/\/[^\s)\]]+/);
  if (!match) return null;
  try {
    const url = new URL(match[0]);
    [...url.searchParams.keys()]
      .filter((key) => key.startsWith("utm_"))
      .forEach((key) => url.searchParams.delete(key));
    return url.toString();
  } catch {
    return null;
  }
}

/** Keeps what fits the rules; an answer without sources counts as empty. */
export function sanitizeAnswer(country: string, raw: unknown): SearchAnswer {
  const empty = { numbers: [], sources: [] };
  if (typeof raw !== "object" || raw === null) return empty;
  const { country_code, numbers, sources } = raw as Record<string, unknown>;
  if (String(country_code).toUpperCase() !== country) return empty;

  const cleanSources = [
    ...new Set(
      (Array.isArray(sources) ? sources : [])
        .map(cleanSource)
        .filter((s) => s !== null),
    ),
  ].slice(0, MAX_SOURCES);
  if (cleanSources.length === 0) return empty;

  const seen = new Set<string>();
  const cleanNumbers: EmergencyNumber[] = [];
  for (const item of Array.isArray(numbers) ? numbers : []) {
    const service = item?.service;
    const number = String(item?.number ?? "").trim();
    if (!RESEARCHED_SERVICES.includes(service)) continue;
    if (!EMERGENCY_NUMBER_PATTERN.test(number)) continue;
    // One number per service: a second, different one is ambiguous.
    if (seen.has(service)) continue;
    seen.add(service);
    cleanNumbers.push({ service, number });
  }
  return { numbers: cleanNumbers, sources: cleanSources };
}

/** The (service, number) pairs present in every answer, in the first answer's order. */
export function agreedNumbers(answers: SearchAnswer[]): EmergencyNumber[] {
  const [first, ...rest] = answers;
  if (!first) return [];
  const key = (n: EmergencyNumber) => `${n.service}:${n.number}`;
  return first.numbers.filter((n) =>
    rest.every((answer) => answer.numbers.some((m) => key(m) === key(n))),
  );
}

type ResponsesApiResult = {
  output?: {
    type: string;
    content?: { type: string; text?: string; refusal?: string }[];
  }[];
  error?: { message?: string };
};

/** One web search. Throws on transient errors so Inngest retries the step. */
export async function searchEmergencyNumbers(
  country: string,
): Promise<SearchAnswer> {
  const model = researchModel();
  const apiKey = serverEnv("OPENAI_API_KEY");
  const name = countryNames.of(country) ?? country;

  return withAgentRun(
    "emergency-numbers-research",
    { model, system: "openai" },
    async () => {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        // Expo's dev fetch shim gives up after 30 s without a response
        // unless told otherwise (see waitFor in gemini.ts).
        ...({ connectTimeout: TIMEOUT_MS } as RequestInit),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          model,
          ...(model.startsWith("gpt-5")
            ? { reasoning: { effort: "low" } }
            : {}),
          tools: [{ type: "web_search" }],
          instructions: INSTRUCTIONS,
          input: `Country: ${name} (ISO 3166-1 alpha-2: ${country}).`,
          text: {
            format: {
              type: "json_schema",
              name: "emergency_numbers",
              strict: true,
              schema: SCHEMA,
            },
          },
          store: false,
        }),
      });

      const body = (await response
        .json()
        .catch(() => ({}))) as ResponsesApiResult;
      if (!response.ok) {
        const message = `OpenAI ${response.status}: ${body.error?.message ?? "no details"}`;
        // Rate limits and outages pass; a bad key, model or request won't.
        if (response.status === 429 || response.status >= 500) {
          throw new Error(message);
        }
        throw new NonRetriableError(message);
      }

      const text = body.output
        ?.find((item) => item.type === "message")
        ?.content?.find((part) => part.type === "output_text")?.text;
      if (!text) throw new Error("OpenAI answer had no text");
      return sanitizeAnswer(country, JSON.parse(text));
    },
  );
}
