import type { IncidentType } from "@/lib/incidents/model";
import type { ReportContent } from "@/lib/reports/model";
import {
  SAFETY_LEVELS,
  type Safety,
  type SafetyLevel,
  type SafetySignal,
} from "@/lib/guidance/model";

// Safety first, without waiting for anything: these rules run on the device
// as soon as the report is on screen (and again on the server for the
// plan). They read the report's own words in its language (English,
// French, Arabic, Darija) and never depend on the AI, a subscription or a
// network call. The AI may add a signal later; it can never remove one.
//
// A match only opens with a calm "is anyone hurt or in danger?" check;
// several signals, a weapon or a fire put the emergency numbers first.
// "No injuries" and the like don't count.

type Terms = { latin: string[]; arabic: string[] };

const TERMS: Record<SafetySignal, Terms> = {
  injury: {
    latin: [
      "injur",
      "wound",
      "bleed",
      "blood",
      "unconscious",
      "fainted",
      "blesse",
      "blessure",
      "saign",
      "inconscient",
      "evanoui",
    ],
    arabic: [
      "جرح",
      "جريح",
      "جرحى",
      "مصاب",
      "إصابة",
      "إصابات",
      "اصابة",
      "نزيف",
      "دم",
      "مجروح",
      "تجرح",
      "فاقد",
      "مغمى",
      "سخف",
    ],
  },
  weapon: {
    latin: ["knife", "gun", "weapon", "firearm", "machete", "couteau", "arme", "pistolet", "fusil"],
    arabic: ["سكين", "سلاح", "مسدس", "جنوي", "جنوية", "ساطور", "سيف"],
  },
  fire: {
    latin: ["fire", "flames", "smoke", "incendie", "flamme", "fumee"],
    arabic: ["حريق", "نار", "دخان", "شعلات", "لهب"],
  },
  threat: {
    latin: ["threat", "stalk", "menace", "menacé", "harcel"],
    arabic: ["تهديد", "يهدد", "هددني", "كيهددني", "يلاحق", "تبعني", "كيتبعني"],
  },
  assault: {
    latin: ["assault", "attacked", "punch", "agress", "frappe", "coups"],
    // Not plain "ضرب": in Darija a car "ضربات" another one.
    arabic: ["اعتداء", "اعتدى", "ضربني", "ضربوني", "تعدى", "هجوم"],
  },
};

// "fire" also starts "firearm" (weapon, found separately) and "feu rouge"
// is a traffic light, so French "feu" isn't a term at all. Nor is a
// "fracture" (a forced lock, in French) or "كسر" (broken glass).
const NEGATIONS_LATIN = new Set([
  "no",
  "not",
  "without",
  "none",
  "nobody",
  "pas",
  "aucun",
  "aucune",
  "sans",
  "ni",
  "rien",
]);
const NEGATIONS_ARABIC = new Set([
  "لا",
  "لم",
  "ليس",
  "ليست",
  "بدون",
  "دون",
  "غير",
  "بلا",
  "والو",
  "ماكاينش",
  "مكاينش",
  "ماكانش",
]);

/** Lower-case, no accents or Arabic diacritics, one space between words. */
export function normalizeText(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .toLowerCase();
}

const ARABIC_PREFIX = /^(?:و|ف|ب|ل|ك)?(?:ال)?/;
const ARABIC_SUFFIX = /(?:ة|ين|ون|ات|ه|ها|هم|ني|و|ا|ي)?$/;

function tokenMatches(token: string, signal: SafetySignal) {
  const { latin, arabic } = TERMS[signal];
  if (/[a-z]/.test(token)) {
    return latin.some((stem) => token.startsWith(normalizeText(stem)));
  }
  const bare = token.replace(ARABIC_PREFIX, "");
  const stems = arabic.map(normalizeText);
  return [token, bare, bare.replace(ARABIC_SUFFIX, "")].some((t) =>
    stems.includes(t),
  );
}

/** Signals in one piece of text, ignoring negated mentions. */
export function signalsIn(text: string): Set<SafetySignal> {
  const found = new Set<SafetySignal>();
  for (const sentence of normalizeText(text).split(/[.!?؟;\n]+/)) {
    const tokens = sentence.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    tokens.forEach((token, i) => {
      for (const signal of Object.keys(TERMS) as SafetySignal[]) {
        if (found.has(signal) || !tokenMatches(token, signal)) continue;
        // "firearm" is a weapon, not a fire.
        if (signal === "fire" && token.startsWith("firearm")) continue;
        const before = tokens.slice(Math.max(0, i - 4), i);
        const negated = before.some(
          (w) => NEGATIONS_LATIN.has(w) || NEGATIONS_ARABIC.has(w),
        );
        if (!negated) found.add(signal);
      }
    });
  }
  return found;
}

const CHECK_CATEGORIES = new Set<IncidentType | "unknown">([
  "accident",
  "harassment",
]);

/** The report's own words → the safety level, before any AI runs. */
export function assessSafety(report: ReportContent): Safety {
  const texts = [
    report.summary,
    ...report.observations.flatMap((o) => [
      o.description,
      o.quote?.original ?? "",
      o.quote?.translation ?? "",
    ]),
    report.userProvided.description ?? "",
    report.userProvided.accountSummary ?? "",
    ...report.userProvided.answers.map((a) => a.answer),
  ];
  const signals = new Set<SafetySignal>();
  for (const text of texts) {
    for (const signal of signalsIn(text)) signals.add(signal);
  }
  return withSignals(
    CHECK_CATEGORIES.has(report.category.value) ? "check" : "none",
    [...signals],
  );
}

const rank = (level: SafetyLevel) => SAFETY_LEVELS.indexOf(level);

function withSignals(base: SafetyLevel, signals: SafetySignal[]): Safety {
  let level = base;
  if (signals.length > 0) level = "check";
  if (
    signals.length >= 2 ||
    signals.includes("weapon") ||
    signals.includes("fire")
  ) {
    level = "urgent";
  }
  if (rank(base) > rank(level)) level = base;
  return { level, signals: [...signals].sort() };
}

/** Adds the AI's signals to the rules' result. Never lowers it. */
export function mergeSafety(rules: Safety, ai: SafetySignal[]): Safety {
  const merged = withSignals(rules.level, [
    ...new Set([...rules.signals, ...ai]),
  ]);
  return rank(merged.level) < rank(rules.level)
    ? { ...merged, level: rules.level }
    : merged;
}
