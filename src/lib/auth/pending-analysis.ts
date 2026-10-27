// "Analyze" pressed while signed out: remember which incident, so analysis
// starts by itself once the person has signed in (PLAN.md sign-in rules: no
// second tap). In memory only: closing the app forgets it, which is fine.

let pendingIncidentId: string | null = null;

export function setPendingAnalysis(incidentId: string) {
  pendingIncidentId = incidentId;
}

/** Returns true (and forgets it) if this incident was waiting for sign-in. */
export function takePendingAnalysis(incidentId: string): boolean {
  if (pendingIncidentId !== incidentId) return false;
  pendingIncidentId = null;
  return true;
}

export function clearPendingAnalysis() {
  pendingIncidentId = null;
}
