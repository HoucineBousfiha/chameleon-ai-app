// An action that needed an account, remembered while the person signs in,
// so it continues by itself afterwards (PLAN.md sign-in rules: no second
// tap). "analyze": send the incident for analysis. "report": open its
// report. In memory only: closing the app forgets it, which is fine.

export type PendingAction = "analyze" | "report";

let pending: { incidentId: string; action: PendingAction } | null = null;

export function setPendingAnalysis(
  incidentId: string,
  action: PendingAction = "analyze",
) {
  pending = { incidentId, action };
}

/**
 * The action waiting for sign-in on this incident (and forgets it), or null
 * if none.
 */
export function takePendingAnalysis(incidentId: string): PendingAction | null {
  if (pending?.incidentId !== incidentId) return null;
  const { action } = pending;
  pending = null;
  return action;
}

export function clearPendingAnalysis() {
  pending = null;
}
