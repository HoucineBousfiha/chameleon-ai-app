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
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

/**
 * Sends an incident for analysis (first report, retry or update) and
 * reports the outcome (AGENTS.md rule 6): a success toast once queued, an
 * error toast when it can only be retried. `progress` drives the analysing
 * screen's steps while it runs.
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
    ): Promise<AnalysisRequestOutcome> => {
      setBusy(true);
      setProgress(null);
      try {
        const outcome = await requestAnalysis(
          incident,
          () => getToken(),
          language,
          setProgress,
        );
        if (outcome.result === "failed") {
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
