import { useAuth } from "@clerk/expo";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLanguage } from "@/i18n";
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

/**
 * Sends an incident for analysis (first report, retry or update) and
 * reports the outcome (AGENTS.md rule 6): a success toast once queued, an
 * error toast when it can only be retried. Without a connection (or on
 * mobile data with a video and "Wi-Fi only" on) it's queued instead and
 * sent by itself later, with an info toast saying so. `progress` drives the
 * analysing screen's steps while it runs.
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
      options: { ignoreWifi?: boolean } = {},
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
        const outcome = await requestAnalysis(
          incident,
          () => getToken(),
          language,
          setProgress,
        );
        if (outcome.result === "requested") await cancelPending(incident.id);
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
