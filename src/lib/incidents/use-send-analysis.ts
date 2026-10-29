import { useAuth } from "@clerk/expo";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLanguage } from "@/i18n";
import {
  requestAnalysis,
  type AnalysisProgress,
  type AnalysisRequestResult,
} from "@/lib/incidents/analysis";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

/**
 * Sends an incident for analysis (first report, retry or update) and
 * reports the outcome (AGENTS.md rule 6): a success toast once queued, an
 * error toast when it can only be retried. `label` describes the upload
 * while it runs.
 */
export function useSendAnalysis() {
  const { t } = useTranslation();
  const { language, locale } = useLanguage();
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);

  const send = useCallback(
    async (
      incident: IncidentDetail,
      successMessage: string = t("analysis.requested"),
    ): Promise<AnalysisRequestResult> => {
      setBusy(true);
      setProgress(null);
      try {
        const result = await requestAnalysis(
          incident,
          () => getToken(),
          language,
          setProgress,
        );
        if (result === "failed") showToast(t("analysis.failed"), "error");
        if (result === "requested") showToast(successMessage);
        return result;
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "analysis" } });
        showToast(t("analysis.failed"), "error");
        return "failed";
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [getToken, language, t],
  );

  const label =
    progress && progress.filesTotal > 0 && progress.filesDone < progress.filesTotal
      ? t("analysis.uploading", {
          done: progress.filesDone + 1,
          total: progress.filesTotal,
          percent: new Intl.NumberFormat(locale, {
            style: "percent",
            maximumFractionDigits: 0,
          }).format(progress.fraction),
        })
      : busy
        ? t("analysis.preparing")
        : null;

  return { send, busy, label };
}
