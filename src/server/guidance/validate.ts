import {
  ACTION_SPECS,
  PRIORITIES,
  SAFETY_SIGNALS,
  isActionType,
  isPlaceCategory,
  type ActionType,
  type Claim,
  type GuidanceAction,
  type GuidanceQuestion,
  type Priority,
  type SafetySignal,
} from "@/lib/guidance/model";

// Backend validation of the plan model's answer. Anything that would put
// unchecked information in front of the person is rejected or removed:
// - a field with a digit, a link or an e-mail: numbers (deadlines, fees,
//   phone numbers, article numbers) may only come from checked claims;
// - unknown action types, priorities or place categories;
// - places the action's catalog entry doesn't allow;
// - claim, question and dependency ids that don't exist.
// A main field that breaks a rule rejects the whole answer (the step is
// retried); a list item that does is dropped.

export class InvalidGuidance extends Error {
  constructor(reason: string) {
    super(`Invalid guidance output: ${reason}`);
    this.name = "InvalidGuidance";
  }
}

const MAX_ACTIONS = 8;
const MAX_QUESTIONS = 3;
const DIGIT = /[0-9٠-٩۰-۹]/;
const LINK = /(https?:\/\/|www\.|\.(com|ma|org|net|gov|fr)\b|@\w)/i;

/** Text the model may show as its own words. */
export const allowedText = (text: string) =>
  !DIGIT.test(text) && !LINK.test(text);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function text(v: unknown, field: string, max: number, required = true) {
  if (typeof v !== "string") throw new InvalidGuidance(`${field} missing`);
  const value = v.trim().replace(/\s+/g, " ");
  if (!value && required) throw new InvalidGuidance(`${field} empty`);
  if (!allowedText(value)) throw new InvalidGuidance(`${field} unchecked detail`);
  return value.slice(0, max);
}

function list(v: unknown, max: number, itemMax: number) {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().replace(/\s+/g, " "))
    .filter((x) => x && allowedText(x))
    .slice(0, max)
    .map((x) => x.slice(0, itemMax));
}

export type ValidatedGuidance = {
  overview: string;
  safetySignals: SafetySignal[];
  actions: GuidanceAction[];
  questions: GuidanceQuestion[];
  limitations: string[];
};

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new InvalidGuidance("not JSON");
  }
}

/** Drops edges that would make a dependency cycle (first come, first kept). */
function acyclic(actions: GuidanceAction[]) {
  const edges = new Map<ActionType, ActionType[]>();
  const reaches = (from: ActionType, to: ActionType, seen = new Set<ActionType>()): boolean => {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (edges.get(from) ?? []).some((n) => reaches(n, to, seen));
  };
  for (const action of actions) {
    const kept: ActionType[] = [];
    for (const dep of action.dependsOn) {
      if (!reaches(dep, action.type)) kept.push(dep);
    }
    action.dependsOn = kept;
    edges.set(action.type, kept);
  }
}

export function validateGuidance(
  raw: unknown,
  claims: Claim[],
): ValidatedGuidance {
  if (!isObject(raw)) throw new InvalidGuidance("not an object");

  const questions: GuidanceQuestion[] = [];
  if (Array.isArray(raw.questions)) {
    for (const q of raw.questions) {
      if (!isObject(q) || typeof q.id !== "string") continue;
      const id = q.id.trim().slice(0, 40);
      if (!id || questions.some((x) => x.id === id)) continue;
      const question = typeof q.question === "string" ? q.question.trim() : "";
      // A question can't carry a number either (no "within 3 days?").
      if (!question || !allowedText(question)) continue;
      questions.push({ id, question: question.slice(0, 200) });
      if (questions.length === MAX_QUESTIONS) break;
    }
  }
  const questionIds = new Set(questions.map((q) => q.id));
  const claimIds = new Set(claims.map((c) => c.id));

  if (!Array.isArray(raw.actions) || raw.actions.length === 0) {
    throw new InvalidGuidance("no actions");
  }
  const actions: GuidanceAction[] = [];
  for (const a of raw.actions) {
    if (!isObject(a)) throw new InvalidGuidance("action not an object");
    if (!isActionType(a.type)) throw new InvalidGuidance("unknown action type");
    if (actions.some((x) => x.type === a.type)) continue;
    if (!PRIORITIES.includes(a.priority as Priority)) {
      throw new InvalidGuidance("unknown priority");
    }
    const type = a.type;
    const allowedPlaces = ACTION_SPECS[type].places;
    actions.push({
      type,
      priority: a.priority as Priority,
      title: text(a.title, "title", 80),
      what: text(a.what, "what", 400),
      why: text(a.why, "why", 300),
      steps: list(a.steps, 6, 220),
      needs: list(a.needs, 8, 140),
      placeCategories: (Array.isArray(a.placeCategories)
        ? a.placeCategories
        : []
      ).filter(
        (c, i, all): c is (typeof allowedPlaces)[number] =>
          isPlaceCategory(c) &&
          allowedPlaces.includes(c) &&
          all.indexOf(c) === i,
      ),
      claimIds: (Array.isArray(a.claimIds) ? a.claimIds : []).filter(
        (id, i, all): id is string =>
          typeof id === "string" && claimIds.has(id) && all.indexOf(id) === i,
      ),
      dependsOn: (Array.isArray(a.dependsOn) ? a.dependsOn : []).filter(
        (d, i, all): d is ActionType =>
          isActionType(d) && d !== type && all.indexOf(d) === i,
      ),
      alternativeTo:
        isActionType(a.alternativeTo) && a.alternativeTo !== type
          ? a.alternativeTo
          : null,
      questionIds: (Array.isArray(a.questionIds) ? a.questionIds : []).filter(
        (id, i, all): id is string =>
          typeof id === "string" && questionIds.has(id) && all.indexOf(id) === i,
      ),
      limitations: list(a.limitations, 3, 220),
    });
    if (actions.length === MAX_ACTIONS) break;
  }

  // Links only between actions that are in the plan.
  const included = new Set(actions.map((a) => a.type));
  for (const action of actions) {
    action.dependsOn = action.dependsOn.filter((d) => included.has(d));
    if (action.alternativeTo && !included.has(action.alternativeTo)) {
      action.alternativeTo = null;
    }
  }
  acyclic(actions);

  // Every checked claim on a topic belongs to that topic's action, even if
  // the model left it out: the person sees what was found, verified or not.
  for (const claim of claims) {
    const action = actions.find((a) => a.type === claim.topic);
    if (action && !action.claimIds.includes(claim.id)) {
      action.claimIds.push(claim.id);
    }
  }

  return {
    overview: text(raw.overview, "overview", 400),
    safetySignals: (Array.isArray(raw.safetySignals)
      ? raw.safetySignals
      : []
    ).filter(
      (s, i, all): s is SafetySignal =>
        SAFETY_SIGNALS.includes(s as SafetySignal) && all.indexOf(s) === i,
    ),
    actions,
    // Questions no action uses are still worth asking: they affect the plan.
    questions,
    limitations: list(raw.limitations, 4, 220),
  };
}
