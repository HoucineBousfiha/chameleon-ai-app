import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { CostNote } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { StatusChange } from "@/components/ui/status-change";
import { useLanguage } from "@/i18n";
import {
  setPendingAnalysis,
  takePendingAnalysis,
} from "@/lib/auth/pending-analysis";
import { useGetToken } from "@/lib/auth/use-get-token";
import { useBilling } from "@/lib/billing/api";
import { reportEstimate } from "@/lib/billing/estimate";
import { useBillingFormat } from "@/lib/billing/format";
import { usePendingAnalysis } from "@/lib/incidents/analysis-queue";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

/**
 * "Analyze with AI" (design: bottom of Add details). Needs an account:
 * signed out, it opens sign-in and continues by itself once the person is
 * signed in (no second tap). Opens the analysing screen
 * (design/ai-analyse-screen-ui.png), which uploads this incident's evidence
 * and queues the analysis. Once requested, it becomes "View report"; signed
 * out, that opens the sign-in sheet (saying the report needs an account)
 * and then the report.
 */
export function AnalyzeButton({ incident }: { incident: IncidentDetail }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const { isLoaded, isSignedIn } = useAuth();

  const pending = usePendingAnalysis(incident.id);
  // The cost, said before the tap (the server never charges more).
  const getStableToken = useGetToken();
  const billing = useBilling(getStableToken, !!isSignedIn);
  const format = useBillingFormat();
  const hasEvidence = incident.media.length > 0 || incident.voiceNote !== null;
  const requested = incident.analysisRequestedAt !== null;

  const start = useCallback(() => {
    router.push({
      pathname: "/incident/[id]/report",
      params: { id: incident.id, send: "1" },
    });
  }, [incident.id]);

  const openReport = useCallback(() => {
    router.push(`/incident/${incident.id}/report`);
  }, [incident.id]);

  // Back from sign-in: continue what was waiting for it.
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const action = takePendingAnalysis(incident.id);
    if (!action) return;
    // Next tick: lets the sign-in sheet finish closing first.
    const id = setTimeout(action === "report" ? openReport : start, 0);
    return () => clearTimeout(id);
  }, [isLoaded, isSignedIn, incident.id, openReport, start]);

  const viewReport = () => {
    // Reports live with the account: sign in first, then straight to it.
    if (isLoaded && !isSignedIn) {
      setPendingAnalysis(incident.id, "report");
      router.push({ pathname: "/sign-in", params: { reason: "report" } });
      return;
    }
    openReport();
  };

  const onPress = () => {
    if (!hasEvidence) {
      showToast(t("analysis.needsEvidence"), "info");
      return;
    }
    if (!isSignedIn) {
      setPendingAnalysis(incident.id);
      router.push("/sign-in");
      return;
    }
    start();
  };

  // Analyze → waiting → View report: each switch eases in (StatusChange).
  const phase = pending ? `pending:${pending.reason}` : requested ? "requested" : "analyze";
  const wrap = (button: ReactElement) => (
    <StatusChange value={phase} radius={27}>
      {button}
    </StatusChange>
  );

  // Queued: waiting for a connection or for Wi-Fi; opens the report
  // screen, which says so and lets the person send now or cancel.
  if (pending) {
    return wrap(
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          pending.reason === "offline" ? t("analysis.waitingOffline") : t("analysis.waitingWifi")
        }
        onPress={openReport}
        className="h-[54px] flex-row items-center justify-center gap-2 rounded-full border border-electric active:opacity-80 dark:border-electric-dark"
      >
        <SymbolView
          name={
            pending.reason === "offline"
              ? { ios: "wifi.slash", android: "wifi_off" }
              : { ios: "clock", android: "schedule" }
          }
          size={18}
          tintColor={palette.electric}
        />
        <AppText weight="semibold" className="text-[17px] text-electric dark:text-electric-dark">
          {pending.reason === "offline" ? t("analysis.waitingOffline") : t("analysis.waitingWifi")}
        </AppText>
      </Pressable>
    );
  }

  if (requested) {
    return wrap(
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("analysis.viewReport")}
        onPress={viewReport}
        className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
      >
        <SymbolView
          name={{ ios: "doc.text.magnifyingglass", android: "summarize" }}
          size={18}
          tintColor={palette.onElectric}
        />
        <AppText
          weight="semibold"
          className="text-[17px] text-on-electric dark:text-on-electric-dark"
        >
          {t("analysis.viewReport")}
        </AppText>
        <ChevronForwardIcon size={14} color={palette.onElectric} rtl={rtl} />
      </Pressable>
    );
  }

  const estimate =
    billing.state.kind === "loaded" && hasEvidence
      ? reportEstimate(
          billing.state.status,
          [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])],
          "analysis",
        )
      : null;
  const cost =
    billing.state.kind !== "loaded" || !estimate
      ? null
      : estimate.free
        ? t("billing.cost.free")
        : t("billing.cost.uses", {
            cost: format.count(estimate.cost),
            available: format.count(billing.state.status.credits.available),
          });

  const button = wrap(
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cost ? `${t("analysis.analyze")}. ${cost}` : t("analysis.analyze")}
      accessibilityState={{ disabled: !isLoaded }}
      disabled={!isLoaded}
      onPress={onPress}
      className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
    >
      <SymbolView
        name={{ ios: "sparkles", android: "auto_awesome" }}
        size={18}
        tintColor={palette.onElectric}
      />
      <AppText
        weight="semibold"
        className="text-[17px] text-on-electric dark:text-on-electric-dark"
      >
        {t("analysis.analyze")}
      </AppText>
    </Pressable>
  );
  if (!cost) return button;
  return (
    <View>
      {button}
      {/* Tapping the cost explains what a credit buys. */}
      <CostNote text={cost} onPress={() => router.push("/credits-info")} />
    </View>
  );
}
