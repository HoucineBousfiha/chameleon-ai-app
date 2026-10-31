import { useAuth } from "@clerk/expo";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";

import { useGetToken } from "@/lib/auth/use-get-token";
import { listPending, processQueue } from "@/lib/incidents/analysis-queue";
import { onConnectionChange } from "@/lib/network";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

const RETRY_EVERY_MS = 60_000;
const START_DELAY_MS = 5000;

/**
 * Sends queued analyses as soon as they can go: when the connection comes
 * back (or Wi-Fi, for videos), when the app returns to the foreground, a
 * few seconds after launch, and every minute while something waits.
 * Signed out, everything stays queued. One toast per analysis sent
 * (AGENTS.md rule 6), and one when a send is given up on.
 */
export function AnalysisQueueRunner() {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const getToken = useGetToken();

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    const run = () => {
      processQueue(() => getToken())
        .then((outcomes) => {
          if (!alive) return;
          for (const outcome of outcomes) {
            if (outcome.kind === "needs-credits") {
              showToast(t("billing.toast.queuedNeedsCredits"), "info");
              continue;
            }
            showToast(
              outcome.kind === "sent" ? t("analysis.queuedSent") : t("analysis.queuedGaveUp"),
              outcome.kind === "sent" ? "success" : "error",
            );
          }
        })
        .catch((error) =>
          Sentry.captureException(error, { tags: { feature: "analysis-queue" } }),
        );
    };
    const start = setTimeout(run, START_DELAY_MS);
    const offConnection = onConnectionChange((c) => {
      if (c.online) run();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const timer = setInterval(() => {
      void listPending().then((list) => list.length > 0 && run());
    }, RETRY_EVERY_MS);
    return () => {
      alive = false;
      clearTimeout(start);
      clearInterval(timer);
      offConnection();
      appState.remove();
    };
  }, [getToken, isLoaded, isSignedIn, t]);

  return null;
}
