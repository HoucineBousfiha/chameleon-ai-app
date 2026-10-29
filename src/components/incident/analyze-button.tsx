import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import {
  setPendingAnalysis,
  takePendingAnalysis,
} from "@/lib/auth/pending-analysis";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { useSendAnalysis } from "@/lib/incidents/use-send-analysis";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

/**
 * "Analyze with AI" (design: bottom of Add details). Needs an account:
 * signed out, it opens sign-in and the request goes out by itself once the
 * person is signed in (no second tap). Uploads this incident's evidence
 * (progress on the button), queues the analysis and opens the report
 * screen. Once requested, it becomes "View report".
 */
export function AnalyzeButton({ incident }: { incident: IncidentDetail }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const { isLoaded, isSignedIn } = useAuth();
  const { send, busy, label } = useSendAnalysis();

  const hasEvidence = incident.media.length > 0 || incident.voiceNote !== null;
  const requested = incident.analysisRequestedAt !== null;

  const start = useCallback(async () => {
    const result = await send(incident);
    if (result === "signed-out") {
      setPendingAnalysis(incident.id);
      router.push("/sign-in");
    } else if (result === "requested") {
      router.push(`/incident/${incident.id}/report`);
    }
  }, [incident, send]);

  // Back from sign-in: continue the request that was waiting for it.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !takePendingAnalysis(incident.id)) return;
    // Next tick: lets the sign-in sheet finish closing before the request.
    const id = setTimeout(() => void start(), 0);
    return () => clearTimeout(id);
  }, [isLoaded, isSignedIn, incident.id, start]);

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
    void start();
  };

  if (requested && !busy) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("analysis.viewReport")}
        onPress={() => router.push(`/incident/${incident.id}/report`)}
        className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-select active:opacity-80 dark:bg-select-dark"
      >
        <SymbolView
          name={{ ios: "doc.text.magnifyingglass", android: "summarize" }}
          size={18}
          tintColor={palette.electric}
        />
        <AppText
          weight="semibold"
          className="text-[16px] text-electric dark:text-electric-dark"
        >
          {t("analysis.viewReport")}
        </AppText>
        <ChevronForwardIcon size={14} color={palette.electric} rtl={rtl} />
      </Pressable>
    );
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ?? t("analysis.analyze")}
        accessibilityState={{ busy, disabled: busy || !isLoaded }}
        disabled={busy || !isLoaded}
        onPress={onPress}
        className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
      >
        {busy ? (
          <>
            <ActivityIndicator color={palette.onElectric} />
            {label ? (
              <AppText
                weight="semibold"
                className="text-[15px] text-on-electric dark:text-on-electric-dark"
              >
                {label}
              </AppText>
            ) : null}
          </>
        ) : (
          <>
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
          </>
        )}
      </Pressable>
    </View>
  );
}
