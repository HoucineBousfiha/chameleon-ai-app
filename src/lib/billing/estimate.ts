import { analysisCost, videoSecondsOf, type BillingStatus } from "@/lib/billing/model";

// What an analysis will cost, shown before the person commits. Uses the
// server's own pricing rules (from GET /api/billing); the server checks it
// again and refuses to charge more than this (409 cost_changed).

export type CostEstimate = {
  /** Credits it costs (what's sent as `expectedCost`). */
  cost: number;
  /** Covered by the free analysis instead of credits. */
  free: boolean;
  /** Free, or enough credits: the server will start it. */
  affordable: boolean;
};

export function estimateCost(
  status: BillingStatus,
  evidence: { kind: string; durationMs: number | null }[],
  kind: "analysis" | "update",
): CostEstimate {
  const cost =
    kind === "update"
      ? status.pricing.update
      : analysisCost(status.pricing.analysis, videoSecondsOf(evidence));
  const free = kind === "analysis" && status.trial === "available";
  return { cost, free, affordable: free || status.credits.available >= cost };
}
