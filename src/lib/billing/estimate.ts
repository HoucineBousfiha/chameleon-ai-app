import {
  guidanceCost,
  mediaOf,
  reportCost,
  type BillingStatus,
  type ReportCost,
} from "@/lib/billing/model";

// What an AI feature will cost, shown before the person commits. Uses the
// server's own pricing rules (from GET /api/billing); the server checks it
// again and refuses to charge more than this (409 cost_changed).

export type CostEstimate = {
  /**
   * Credits it costs (what's sent as `expectedCost`), even when free: the
   * server checks the cost before it applies the free trial.
   */
  cost: number;
  /** Covered by the free trial instead of credits. */
  free: boolean;
  /** Free, or enough credits: the server will start it. */
  affordable: boolean;
};

const estimate = (status: BillingStatus, cost: number, free: boolean): CostEstimate => ({
  cost,
  free,
  affordable: free || status.credits.available >= cost,
});

/** A report (or an update) of this evidence, part by part. */
export function reportEstimate(
  status: BillingStatus,
  evidence: { kind: string; durationMs: number | null }[],
  kind: "analysis" | "update",
): CostEstimate & { parts: ReportCost } {
  const parts = reportCost(status.pricing, mediaOf(evidence), kind);
  const free = kind === "analysis" && status.trial === "available";
  return { ...estimate(status, parts.total, free), parts };
}

/**
 * A Next steps plan. Free for the incident the free analysis was used on,
 * until its first plan is ready. Costs less without a country (no official
 * research runs).
 */
export function guidanceEstimate(
  status: BillingStatus,
  incidentId: string,
  options: { withSources: boolean; firstPlan: boolean },
): CostEstimate {
  const free = options.firstPlan && status.freePlanIncidentId === incidentId;
  return estimate(status, guidanceCost(status.pricing, options.withSources), free);
}

/** A written document (statement, timeline, complaint). */
export function documentEstimate(status: BillingStatus): CostEstimate {
  return estimate(status, status.pricing.document, false);
}
