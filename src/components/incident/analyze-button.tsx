import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import {
  setPendingAnalysis,
  takePendingAnalysis,
} from "@/lib/auth/pending-analysis";
import { requestAnalysis } from "@/lib/incidents/analysis";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

/**
 * "Analyze with AI" (design: bottom of Add details). Needs an account:
 * signed out, it opens sign-in and the request goes out by itself once the
 * person is signed in (no second tap). The server checks the session.
 */
export function AnalyzeButton({ incident }: { incident: IncidentDetail }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [busy, setBusy] = useState(false);

  const hasEvidence = incident.media.length > 0 || incident.voiceNote !== null;
  const requested = incident.analysisRequestedAt !== null;

  const send = useCallback(async () => {
    setBusy(true);
    try {
      const result = await requestAnalysis(incident, () => getToken());
      if (result === "signed-out") {
        setPendingAnalysis(incident.id);
        router.push("/sign-in");
      } else if (result === "failed") {
        showToast(t("analysis.failed"), "error");
      } else {
        showToast(t("analysis.requested"));
      }
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "analysis" } });
      showToast(t("analysis.failed"), "error");
    } finally {
      setBusy(false);
    }
  }, [getToken, incident, t]);

  // Back from sign-in: continue the request that was waiting for it.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !takePendingAnalysis(incident.id)) return;
    // Next tick: lets the sign-in sheet finish closing before the request.
    const id = setTimeout(() => void send(), 0);
    return () => clearTimeout(id);
  }, [isLoaded, isSignedIn, incident.id, send]);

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
    void send();
  };

  if (requested) {
    return (
      <View className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-select dark:bg-select-dark">
        <SymbolView
          name={{ ios: "checkmark.circle.fill", android: "check_circle" }}
          size={18}
          tintColor={palette.electric}
        />
        <AppText
          weight="semibold"
          className="text-[16px] text-electric dark:text-electric-dark"
        >
          {t("analysis.requested")}
        </AppText>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("analysis.analyze")}
      accessibilityState={{ busy, disabled: busy || !isLoaded }}
      disabled={busy || !isLoaded}
      onPress={onPress}
      className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
    >
      {busy ? (
        <ActivityIndicator color={palette.onElectric} />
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
  );
}
