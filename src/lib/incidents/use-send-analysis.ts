import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useLanguage } from "@/i18n";
import { refreshBilling } from "@/lib/billing/api";
import { estimateCost } from "@/lib/billing/estimate";
import type { PaymentRequired } from "@/lib/billing/model";
import {
  requestAnalysis,
  type AnalysisProgress,
  type AnalysisRequestOutcome,
} from "@/lib/incidents/analysis";
import type { IncidentDetail } from "@/lib/incidents/repository";
import {
  blockReason,
  cancelPending,
  queueAnalysis,
  type QueueReason,
} from "@/lib/incidents/analysis-queue";
import { currentConnection } from "@/lib/network";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

/** No plan: the paywall. Subscribed but out of credits: wait or buy a pack. */
function openPayment(reason: PaymentRequired["reason"]) {
  if (reason === "subscription_required") router.push("/paywall");
  else router.push("/credits?reason=out");
}

/** A decision, so a native dialog (AGENTS.md rule 6). */
function confirmCost(t: TFunction, cost: number) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      t("billing.cost.changedTitle"),
      t("billing.cost.changedBody", { cost }),
      [
        { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
        { text: t("billing.cost.continue"), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/**
 * Sends an incident for analysis (first report, retry or update) and
 * reports the outcome (AGENTS.md rule 6): a success toast once queued, an
 * error toast when it can only be retried. Without a connection (or on
 * mobile data with a video and "Wi-Fi only" on) it's queued instead and
 * sent by itself later, with an info toast saying so. `progress` drives the
 * analysing screen's steps while it runs.
 *
 * Paid AI (PLAN.md Phase 11): the cost was shown before the tap and is
 * sent along, so the server never charges more. Known to be unpaid (no free
 * analysis, not enough credits), nothing is uploaded: the paywall or the
 * credits screen opens. The server decides in the end; its "payment
 * required" answer opens them too. Recording never depends on any of this.
 */
export function useSendAnalysis() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);

  const send = useCallback(
    async (
      incident: IncidentDetail,
      successMessage: string = t("analysis.requested"),
      options: { ignoreWifi?: boolean; kind?: "analysis" | "update" } = {},
    ): Promise<AnalysisRequestOutcome> => {
      setBusy(true);
      setProgress(null);
      try {
        const queue = async (reason: QueueReason): Promise<AnalysisRequestOutcome> => {
          await queueAnalysis(incident.id, language, reason);
          showToast(
            reason === "offline" ? t("analysis.queuedOffline") : t("analysis.queuedWifi"),
            "info",
          );
          return { result: "queued", version: null };
        };
        const blocked = await blockReason(incident, options.ignoreWifi);
        if (blocked) return await queue(blocked);

        const status = await refreshBilling(() => getToken());
        let expectedCost: number | null = null;
        if (status) {
          const evidence = [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])];
          const estimate = estimateCost(status, evidence, options.kind ?? "analysis");
          if (!estimate.affordable) {
            openPayment(status.subscription?.active ? "insufficient_credits" : "subscription_required");
            return { result: "payment-required", version: null };
          }
          expectedCost = estimate.cost;
        }

        let outcome = await requestAnalysis(
          incident,
          () => getToken(),
          language,
          setProgress,
          expectedCost,
        );
        if (outcome.result === "cost-changed" && outcome.cost !== undefined) {
          if (!(await confirmCost(t, outcome.cost))) return outcome;
          outcome = await requestAnalysis(
            incident,
            () => getToken(),
            language,
            setProgress,
            outcome.cost,
          );
        }
        if (outcome.result === "payment-required") {
          await cancelPending(incident.id);
          void refreshBilling(() => getToken());
          openPayment(outcome.payment?.reason ?? "subscription_required");
          return outcome;
        }
        if (outcome.result === "requested") {
          await cancelPending(incident.id);
          void refreshBilling(() => getToken());
        }
        if (outcome.result === "failed") {
          // Lost the connection on the way: it waits for it instead.
          if (!(await currentConnection()).online) return await queue("offline");
          showToast(t("analysis.failed"), "error");
        }
        if (outcome.result === "requested") showToast(successMessage);
        return outcome;
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "analysis" } });
        showToast(t("analysis.failed"), "error");
        return { result: "failed", version: null };
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [getToken, language, t],
  );

  return { send, busy, progress };
}
