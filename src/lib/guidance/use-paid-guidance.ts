import { useAuth } from "@clerk/expo";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { refreshBilling, useBilling } from "@/lib/billing/api";
import {
  documentEstimate,
  guidanceEstimate,
  type CostEstimate,
} from "@/lib/billing/estimate";
import { useBillingFormat } from "@/lib/billing/format";
import type { BillingStatus } from "@/lib/billing/model";
import { openPayment, payAndSend } from "@/lib/billing/payment";
import { prepareDocument, requestPlan } from "@/lib/guidance/api";
import type { DocumentKind, GuidanceView, IncidentDocument } from "@/lib/guidance/model";

// Paid guidance (PLAN.md Phase 11): a Next steps plan and each written
// document cost credits, said before the tap. Known to be unpaid, nothing
// is sent: the paywall or the credits screen opens. The server decides in
// the end and never charges more than what was shown.

/** What decides a plan's price, as the server will see it. */
export function planCostInput(view: GuidanceView | null, country?: string) {
  const confirmed =
    view?.plan?.jurisdiction.basis === "person_confirmed" ? view.plan.jurisdiction.country : null;
  return {
    withSources: !!(country ?? confirmed ?? view?.incidentRegion.country),
    firstPlan: !view?.plan,
  };
}

/** Free / not affordable / sent; "stopped" means nothing was sent or it was cancelled. */
export type PaidRequest<T> = { result: "ok"; value: T } | { result: "stopped" } | { result: "failed" };

function openPaymentFor(status: BillingStatus) {
  openPayment(status.subscription?.active ? "insufficient_credits" : "subscription_required");
}

/** Sends a plan request with its cost. */
export function usePlanRequest(incidentId: string) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const getToken = useGetToken();
  return useCallback(
    async (
      view: GuidanceView | null,
      country?: string,
    ): Promise<PaidRequest<"requested" | "no-report">> => {
      const status = await refreshBilling(getToken);
      let expected: number | null = null;
      if (status) {
        const estimate = guidanceEstimate(status, incidentId, planCostInput(view, country));
        if (!estimate.affordable) {
          openPaymentFor(status);
          return { result: "stopped" };
        }
        expected = estimate.cost;
      }
      const outcome = await payAndSend(t, expected, (cost) =>
        requestPlan(getToken, incidentId, language, country, cost),
      );
      void refreshBilling(getToken);
      if (outcome.result === "ok") return outcome;
      return outcome.result === "failed" ? { result: "failed" } : { result: "stopped" };
    },
    [getToken, incidentId, language, t],
  );
}

/** Prepares a document (free for checklists) with its cost. */
export function useDocumentRequest(incidentId: string, kind: DocumentKind, paid: boolean) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const getToken = useGetToken();
  return useCallback(async (): Promise<PaidRequest<IncidentDocument>> => {
    let expected: number | null = null;
    if (paid) {
      const status = await refreshBilling(getToken);
      if (status) {
        const estimate = documentEstimate(status);
        if (!estimate.affordable) {
          openPaymentFor(status);
          return { result: "stopped" };
        }
        expected = estimate.cost;
      }
    }
    const outcome = await payAndSend(t, expected, (cost) =>
      prepareDocument(getToken, incidentId, kind, language, cost),
    );
    if (paid) void refreshBilling(getToken);
    if (outcome.result === "ok") return outcome;
    return outcome.result === "failed" ? { result: "failed" } : { result: "stopped" };
  }, [getToken, incidentId, kind, language, paid, t]);
}

export type CostLine =
  | { loading: true; estimate: null; text: null }
  | { loading: false; estimate: CostEstimate | null; text: string | null };

/**
 * The cost line shown under a paid button ("Uses AI credits: 6 ·
 * Available: 40", or free). No estimate when signed out or the balance
 * couldn't load: the server still decides.
 */
export function useCostLine(estimateOf: (status: BillingStatus) => CostEstimate): CostLine {
  const { t } = useTranslation();
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const billing = useBilling(getToken, !!isSignedIn);
  const format = useBillingFormat();
  if (billing.state.kind === "loading") return { loading: true, estimate: null, text: null };
  if (billing.state.kind !== "loaded") return { loading: false, estimate: null, text: null };
  const status = billing.state.status;
  const estimate = estimateOf(status);
  return {
    loading: false,
    estimate,
    text: estimate.free
      ? t("billing.cost.freePlan")
      : t("billing.cost.uses", {
          cost: format.count(estimate.cost),
          available: format.count(status.credits.available),
        }),
  };
}
