import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GuidanceSkeleton, JurisdictionRow } from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import {
  ContentText,
  ReportLanguageProvider,
  StatusPanel,
} from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { PageSection } from "@/components/ui/page-section";
import { useGuidance } from "@/lib/guidance/api";
import { goBack } from "@/lib/navigation";

/**
 * Next steps → "About this plan": what's behind the plan, kept off the main
 * screen so it stays about what to do. Where it applies (and changing the
 * country), the plan's own summary, its limits, and what it isn't.
 */
export default function PlanInfoScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, refresh } = useGuidance(id);
  const view = state.kind === "loaded" ? state.view : null;
  const plan = view?.plan ?? null;

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("guidance.flow.about")} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 + insets.bottom }}
        >
          {state.kind === "loading" ? (
            <GuidanceSkeleton />
          ) : !view || !plan ? (
            <StatusPanel
              icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
              title={t("guidance.status.unavailableTitle")}
              body={t("guidance.status.unavailableBody")}
              action={{ label: t("guidance.status.retry"), onPress: refresh }}
            />
          ) : (
            <ReportLanguageProvider value={plan.language}>
              <JurisdictionRow
                view={view}
                onChange={() =>
                  router.push({
                    pathname: "/incident/[id]/jurisdiction",
                    params: {
                      id,
                      ...(plan.jurisdiction.country ? { current: plan.jurisdiction.country } : {}),
                    },
                  })
                }
              />
              <ContentText
                className="mt-5 text-[16px] leading-[24px] text-ink dark:text-ink-dark"
                selectable
              >
                {plan.overview}
              </ContentText>

              {plan.coverage === "general" || plan.limitations.length > 0 ? (
                <PageSection title={t("guidance.limitations")}>
                  <View className="mt-2 gap-2">
                    {plan.coverage === "general" ? (
                      <AppText
                        className="text-[14px] leading-[20px] text-ink dark:text-ink-dark"
                        style={{ textAlign: "left" }}
                      >
                        {plan.jurisdiction.country
                          ? t("guidance.coverage.general")
                          : t("guidance.coverage.unknownCountry")}
                      </AppText>
                    ) : null}
                    {plan.limitations.map((l, i) => (
                      <ContentText key={i} className="text-[14px] leading-[20px] text-muted dark:text-muted-dark">
                        {`• ${l}`}
                      </ContentText>
                    ))}
                  </View>
                </PageSection>
              ) : null}

              <AppText
                className="mt-6 text-[13px] leading-[19px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {t("guidance.progressNote")}
              </AppText>
              <AppText
                className="mt-3 text-[13px] leading-[19px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {t("guidance.disclaimer")}
              </AppText>
            </ReportLanguageProvider>
          )}
        </ScrollView>
      </EvidenceGate>
    </View>
  );
}
