import {
  ACTION_SPECS,
  PRIORITIES,
  type ActionProgress,
  type ActionStatus,
  type ActionType,
  type DocumentKind,
  type DocumentStatus,
  type GuidanceAction,
  type GuidanceAnswer,
  type GuidanceContent,
} from "@/lib/guidance/model";

// Where each action stands, derived from what was recorded. Only real
// conditions finish an action (ACTION_SPECS[type].completion): a reviewed
// document, answered questions, or the person saying they did it. Opening
// a map, a website or a screen never does. Shared by the app and the API.

export type ProgressInput = {
  plan: GuidanceContent;
  progress: ActionProgress[];
  documents: {
    kind: DocumentKind;
    status: DocumentStatus;
    reviewedAt: string | null;
  }[];
  answers: GuidanceAnswer[];
};

const DONE = new Set<ActionStatus>(["completed", "not_applicable"]);

export function actionStatuses(
  input: ProgressInput,
): Map<ActionType, ActionStatus> {
  const stored = new Map(input.progress.map((p) => [p.actionType, p]));
  const documents = new Map(input.documents.map((d) => [d.kind, d]));
  const answered = new Set(
    input.answers.filter((a) => a.answer.trim()).map((a) => a.questionId),
  );
  const actions = new Map(input.plan.actions.map((a) => [a.type, a]));
  const result = new Map<ActionType, ActionStatus>();

  // Own status, ignoring dependencies and alternatives.
  const own = (action: GuidanceAction): ActionStatus => {
    const saved = stored.get(action.type);
    if (saved?.status === "not_applicable") return "not_applicable";
    if (saved?.status === "completed") return "completed";
    const { completion, documents: kinds } = ACTION_SPECS[action.type];
    if (completion.kind === "document") {
      if (documents.get(completion.document)?.reviewedAt) return "completed";
    }
    const unanswered = action.questionIds.filter((id) => !answered.has(id));
    if (
      completion.kind === "answers" &&
      action.questionIds.length > 0 &&
      unanswered.length === 0
    ) {
      return "completed";
    }
    if (unanswered.length > 0) return "waiting_info";
    if (
      completion.kind === "document" &&
      documents.get(completion.document)?.status === "ready"
    ) {
      return "ready_for_review";
    }
    if (saved?.status === "in_progress") return "in_progress";
    if (kinds.some((kind) => documents.has(kind))) return "in_progress";
    return "not_started";
  };

  const resolve = (type: ActionType, depth: number): ActionStatus => {
    const cached = result.get(type);
    if (cached) return cached;
    const action = actions.get(type);
    if (!action) return "not_applicable";
    let status = own(action);
    if (!DONE.has(status) && action.alternativeTo) {
      const other = actions.get(action.alternativeTo);
      if (other && own(other) === "completed") status = "not_applicable";
    }
    if (!DONE.has(status) && depth < 8) {
      const blocked = action.dependsOn.some(
        (dep) => actions.has(dep) && !DONE.has(resolve(dep, depth + 1)),
      );
      if (blocked) status = "blocked";
    }
    result.set(type, status);
    return status;
  };

  for (const action of input.plan.actions) resolve(action.type, 0);
  return result;
}

const ACTIONABLE: ActionStatus[] = [
  "ready_for_review",
  "in_progress",
  "waiting_info",
  "not_started",
];

/** Plan order within each priority: urgent first, optional last. */
export function orderedActions(plan: GuidanceContent): GuidanceAction[] {
  return plan.actions
    .map((action, index) => ({ action, index }))
    .sort(
      (a, b) =>
        PRIORITIES.indexOf(a.action.priority) -
          PRIORITIES.indexOf(b.action.priority) || a.index - b.index,
    )
    .map((x) => x.action);
}

/** The one action to do next, or null when nothing is left. */
export function nextAction(
  plan: GuidanceContent,
  statuses: Map<ActionType, ActionStatus>,
): GuidanceAction | null {
  return (
    orderedActions(plan).find((a) =>
      ACTIONABLE.includes(statuses.get(a.type) ?? "not_started"),
    ) ?? null
  );
}

/** In-app tasks only: never presented as the matter being resolved. */
export function progressCounts(statuses: Map<ActionType, ActionStatus>) {
  let done = 0;
  let total = 0;
  for (const status of statuses.values()) {
    if (status === "not_applicable") continue;
    total++;
    if (status === "completed") done++;
  }
  return { done, total };
}
