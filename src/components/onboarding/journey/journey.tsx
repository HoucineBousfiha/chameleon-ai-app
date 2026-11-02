import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, View } from "react-native";
import Animated, { Keyframe } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AccessStep } from "@/components/onboarding/journey/access-step";
import { CommitStep, PaidStep, ReviewStep, SummaryStep } from "@/components/onboarding/journey/closing-steps";
import { FacetProgress } from "@/components/onboarding/journey/facet-progress";
import { FirstPaywall } from "@/components/onboarding/journey/first-paywall";
import { preloadMascots } from "@/components/onboarding/journey/kit";
import { MomentStep, PromiseStep, type StepProps } from "@/components/onboarding/journey/intro-steps";
import { MirrorStep } from "@/components/onboarding/journey/mirror-step";
import { HardestStep, HistoryStep, WorriesStep } from "@/components/onboarding/journey/question-steps";
import {
  AnalyzingStep,
  CaptureStep,
  DetailsStep,
  HomeStep,
  PlanStep,
  ReportStep,
} from "@/components/onboarding/journey/practice-steps";
import { useIntro } from "@/components/splash/intro";
import { OrganicBackground } from "@/components/splash/organic-background";
import { ChevronBackIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { trackOnboardingStarted, trackStepViewed } from "@/lib/events/onboarding";
import { haptic } from "@/lib/haptics";
import { goToStep, JOURNEY_STEPS, useJourney, type JourneyStep } from "@/lib/onboarding/journey";
import { usePalette } from "@/theme/use-palette";

// The first launch, as one story on one screen, so the motion carries from step
// to step and the logo in the top bar keeps filling in:
// problem → the three steps → questions that listen → the AI mirrors them
// → a practice incident on the app's own screens → shortcuts for next time
// → a rating → what they did
// → the price, upfront → a commitment → the paywall. Steps with a choice to make
// stay reachable with Back.

const STEPS: Record<Exclude<JourneyStep, "paywall">, ComponentType<StepProps>> = {
  moment: MomentStep,
  promise: PromiseStep,
  worries: WorriesStep,
  hardest: HardestStep,
  history: HistoryStep,
  mirror: MirrorStep,
  home: HomeStep,
  capture: CaptureStep,
  details: DetailsStep,
  analyzing: AnalyzingStep,
  report: ReportStep,
  plan: PlanStep,
  access: AccessStep,
  review: ReviewStep,
  summary: SummaryStep,
  paid: PaidStep,
  commit: CommitStep,
};

/** Drawn as the real screens they teach: no journey background or top bar. */
const PRACTICE_STEPS: readonly JourneyStep[] = ["home", "capture", "details", "analyzing", "report", "plan"];

const SHIFT = 44;
const pageIn = (from: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: from }] },
    100: { opacity: 1, transform: [{ translateX: 0 }] },
  }).duration(300);
const pageOut = (to: number) =>
  new Keyframe({
    0: { opacity: 1, transform: [{ translateX: 0 }] },
    100: { opacity: 0, transform: [{ translateX: to }] },
  }).duration(200);

export function Journey() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const { interactive } = useIntro();
  const { step } = useJourney();
  const index = JOURNEY_STEPS.indexOf(step);

  // Which way this page change goes, kept while its animations run.
  const [seen, setSeen] = useState({ index, forward: true });
  if (seen.index !== index) setSeen({ index, forward: index > seen.index });
  const sign = (seen.forward ? 1 : -1) * (rtl ? -1 : 1);

  useFocusEffect(
    useCallback(() => {
      trackOnboardingStarted();
      trackStepViewed(step);
      // Anything that failed to load earlier (no network then) gets another try.
      preloadMascots();
    }, [step]),
  );

  const next = useCallback(() => {
    haptic.tick();
    const following = JOURNEY_STEPS[JOURNEY_STEPS.indexOf(step) + 1];
    if (following) goToStep(following);
  }, [step]);

  const back = useCallback(() => {
    haptic.tick();
    // The analysing screen moves on by itself: going back to it would bounce.
    const previous = step === "report" ? "details" : JOURNEY_STEPS[JOURNEY_STEPS.indexOf(step) - 1];
    if (previous) goToStep(previous);
    // Reopened mid-journey there's nothing below: the picker animates as a pop.
    else if (router.canGoBack()) router.back();
    else router.replace("/language");
  }, [step]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  if (step === "paywall") {
    return (
      <Animated.View entering={pageIn(SHIFT * sign)} className="flex-1">
        <FirstPaywall />
      </Animated.View>
    );
  }

  const Step = STEPS[step];
  if (PRACTICE_STEPS.includes(step)) {
    return (
      <View className="flex-1 bg-canvas dark:bg-canvas-dark" pointerEvents={interactive ? "auto" : "none"}>
        <Animated.View
          key={step}
          entering={pageIn(SHIFT * sign)}
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        >
          <Step onNext={next} onBack={back} />
        </Animated.View>
      </View>
    );
  }

  return (
    <View className="flex-1" pointerEvents={interactive ? "auto" : "none"}>
      <OrganicBackground flow="first" />
      <View className="flex-row items-center gap-3 px-5 pb-2" style={{ paddingTop: insets.top + 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          hitSlop={8}
          onPress={back}
          className="h-11 w-11 items-center justify-center rounded-full border border-line bg-surface active:opacity-80 dark:border-line-dark dark:bg-surface-dark"
        >
          <ChevronBackIcon color={palette.ink} rtl={rtl} size={20} />
        </Pressable>
        <FacetProgress step={index} total={JOURNEY_STEPS.length} />
      </View>
      <View className="flex-1">
        <Animated.View
          key={step}
          entering={pageIn(SHIFT * sign)}
          exiting={pageOut(-SHIFT * sign)}
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        >
          <Step onNext={next} onBack={back} />
        </Animated.View>
      </View>
    </View>
  );
}
