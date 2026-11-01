// The first-launch journey's answers and its AI personalization, shared by
// the app and the server (no React Native imports). The app only ever sends
// the answers people tap, from these fixed lists, never free text: nothing
// about a real person or a real incident reaches the AI at this point.

import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import { normalizeCountry } from "@/lib/region/resolve";

export const WORRIES = [
  "accident",
  "theft",
  "scam",
  "harassment",
  "dispute",
  "property_damage",
] as const;
export type Worry = (typeof WORRIES)[number];

export const HARDEST = ["what_to_do", "proof", "rights", "calm", "paperwork"] as const;
export type Hardest = (typeof HARDEST)[number];

export const HISTORY = ["recent", "past", "never"] as const;
export type History = (typeof HISTORY)[number];

/** What a step of the personal plan uses in the app. */
export const PLAN_FEATURES = [
  "record",
  "seal",
  "report",
  "plan",
  "documents",
  "nearby",
  "emergency",
  "fast_access",
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

export type Answers = {
  worries: Worry[];
  hardest: Hardest | null;
  history: History | null;
};

export type PersonalizeRequest = {
  worries: Worry[];
  hardest: Hardest;
  history: History;
  language: AppLanguage;
  country: string | null;
};

export type PlanStep = { feature: PlanFeature; title: string; detail: string };

/** The practice report's content, about an imagined scene of the first worry. */
export type PracticeReport = {
  observed: [string, string];
  possible: string;
  question: string;
  ifYes: string;
  ifNo: string;
};

export type Personalized = {
  headline: string;
  mirror: string;
  plan: PlanStep[];
  practice: PracticeReport;
};

export const PLAN_SIZE = 3;

const includes = <T extends string>(list: readonly T[], value: unknown): value is T =>
  list.includes(value as T);

/** A request's body, or null: only the fixed answers get through. */
export function parsePersonalizeRequest(body: unknown): PersonalizeRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const { worries, hardest, history, language, country } = body as Record<string, unknown>;
  if (!Array.isArray(worries) || worries.length === 0 || worries.length > WORRIES.length) {
    return null;
  }
  if (!worries.every((w) => includes(WORRIES, w))) return null;
  if (!includes(HARDEST, hardest) || !includes(HISTORY, history)) return null;
  if (!isAppLanguage(language)) return null;
  return {
    worries: [...new Set(worries as Worry[])],
    hardest,
    history,
    language,
    country: normalizeCountry(country),
  };
}

// Any digit, in any script, or a link: the AI was told to write none, since a
// number here could read as a phone number, a law or a statistic.
const FORBIDDEN = /\p{Nd}|https?:|www\./iu;

function line(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > max || FORBIDDEN.test(text)) return null;
  return text;
}

/** The AI's answer held to its shape and limits, or null if anything is off. */
export function parsePersonalized(raw: unknown): Personalized | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const headline = line(r.headline, 90);
  const mirror = line(r.mirror, 260);
  if (!headline || !mirror || !Array.isArray(r.plan)) return null;

  const plan: PlanStep[] = [];
  for (const item of r.plan as Record<string, unknown>[]) {
    const title = line(item?.title, 70);
    const detail = line(item?.detail, 160);
    if (!includes(PLAN_FEATURES, item?.feature) || !title || !detail) return null;
    if (!plan.some((p) => p.feature === item.feature)) {
      plan.push({ feature: item.feature, title, detail });
    }
  }
  if (plan.length < PLAN_SIZE) return null;

  const p = r.practice as Record<string, unknown> | null | undefined;
  const seen = Array.isArray(p?.observed) ? p.observed : [];
  const first = line(seen[0], 110);
  const second = line(seen[1], 110);
  const possible = line(p?.possible, 130);
  const question = line(p?.question, 110);
  const ifYes = line(p?.ifYes, 130);
  const ifNo = line(p?.ifNo, 130);
  if (!first || !second || !possible || !question || !ifYes || !ifNo) return null;

  return {
    headline,
    mirror,
    plan: plan.slice(0, PLAN_SIZE),
    practice: { observed: [first, second], possible, question, ifYes, ifNo },
  };
}
