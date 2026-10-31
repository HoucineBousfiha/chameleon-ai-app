import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GuidanceSkeleton, QuestionsCard } from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { CostNote, ReportLanguageProvider, StatusPanel } from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { KeyboardAwareScrollView } from "@/components/ui/keyboard-aware";
import { KeyboardStickyFooter } from "@/components/ui/keyboard-sticky-footer";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useGetToken } from "@/lib/auth/use-get-token";
import { guidanceEstimate } from "@/lib/billing/estimate";
import { saveGuidanceAnswers, useGuidance } from "@/lib/guidance/api";
import { planCostInput, useCostLine, usePlanRequest } from "@/lib/guidance/use-paid-guidance";
import { goBack } from "@/lib/navigation";
import { showToast } from "@/lib/toast";

/**
 * Next steps → "Quick questions": the plan's questions on their own page,
 * with one button that saves the answers and updates the plan for them.
 */
export default function QuestionsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const getToken = useGetToken();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, refresh } = useGuidance(id);
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  const view = state.kind === "loaded" ? state.view : null;
  const plan = view?.plan ?? null;
  const askForPlan = usePlanRequest(id);
  // The answers rebuild the plan: that costs credits, said before the tap.
  const cost = useCostLine((status) => guidanceEstimate(status, id, planCostInput(view)));
  const saved = Object.fromEntries(
    (state.kind === "loaded" ? state.view.answers : []).map((a) => [a.questionId, a.answer]),
  );
  const values = typed ?? saved;
  const anyAnswer = plan?.questions.some((q) => (values[q.id] ?? "").trim()) ?? false;

  const save = async () => {
    if (!plan) return;
    setBusy(true);
    const answers = await saveGuidanceAnswers(
      getToken,
      id,
      plan.version,
      plan.questions.map((q) => ({ questionId: q.id, answer: values[q.id] ?? "" })),
    );
    if (!answers) {
      setBusy(false);
      showToast(t("guidance.questions.failed"), "error");
      return;
    }
    // The answers change what to do: the plan is prepared again with them.
    const outcome = await askForPlan(view);
    setBusy(false);
    const requested = outcome.result === "ok" && outcome.value === "requested";
    showToast(requested ? t("toast.planRequested") : t("toast.answersSaved"));
    // Not paid for: the paywall or the credits screen is open over this one.
    if (outcome.result !== "stopped") goBack();
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("guidance.questions.title")} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <KeyboardAwareScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 + insets.bottom }}
        >
          {state.kind === "loading" ? (
            <GuidanceSkeleton />
          ) : !plan ? (
            <StatusPanel
              icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
              title={t("guidance.status.unavailableTitle")}
              body={t("guidance.status.unavailableBody")}
              action={{ label: t("guidance.status.retry"), onPress: refresh }}
            />
          ) : (
            <ReportLanguageProvider value={plan.language}>
              <AppText
                className="mb-4 text-[15px] leading-[21px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {t("guidance.flow.questionsBody")}
              </AppText>
              <QuestionsCard
                questions={plan.questions}
                values={values}
                onChange={(qid, value) => setTyped({ ...values, [qid]: value })}
              />
            </ReportLanguageProvider>
          )}
        </KeyboardAwareScrollView>
        {plan ? (
          <KeyboardStickyFooter>
            <PrimaryButton
              label={t("guidance.questions.saveAndUpdate")}
              onPress={() => void save()}
              busy={busy}
              disabled={!anyAnswer}
            />
            {cost.text ? (
              <CostNote text={cost.text} onPress={() => router.push("/credits-info")} />
            ) : null}
          </KeyboardStickyFooter>
        ) : null}
      </EvidenceGate>
    </View>
  );
}
