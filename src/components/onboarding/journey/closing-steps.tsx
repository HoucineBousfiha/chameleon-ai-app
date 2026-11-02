import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import {
  IconTile,
  MascotScene,
  QuietButton,
  Rise,
  StepFrame,
  useBreath,
  useSceneSize,
} from "@/components/onboarding/journey/kit";
import { usePersonalized } from "@/components/onboarding/journey/mirror-step";
import { WORRY_ICONS } from "@/components/onboarding/journey/presentation";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { fetchBillingCatalog } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import { guidanceCost, reportCost, type BillingCatalog } from "@/lib/billing/model";
import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { primaryServiceEntry } from "@/lib/emergency";
import { haptic } from "@/lib/haptics";
import { disclaimerAcceptance } from "@/lib/launch/launch-flow";
import { useJourney } from "@/lib/onboarding/journey";
import { useEmergencyInfo } from "@/lib/region/detect";
import { askForReviewNow } from "@/lib/review/ask-for-review";
import { usePalette } from "@/theme/use-palette";

// The way out of the story: a rating, what the person did, the price said out
// loud, a commitment, then the paywall.

function WaveStar({ index }: { index: number }) {
  const { palette } = usePalette();
  const s = useSharedValue(1);
  useEffect(() => {
    s.set(
      withDelay(
        300 + index * 130,
        withRepeat(
          withSequence(
            withTiming(1.28, { duration: 240 }),
            withTiming(1, { duration: 280 }),
            withDelay(1900, withTiming(1, { duration: 0 })),
          ),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(s);
  }, [index, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Animated.View style={style}>
      <SymbolView name={{ ios: "star.fill", android: "star" }} size={32} tintColor={palette.electric} />
    </Animated.View>
  );
}

/**
 * Asks for a rating with the store's own prompt, whatever the person thinks: no
 * filter in front of it. The stars are decoration, not an input: they can't
 * send anyone anywhere. The system may show nothing (it limits its prompt), so
 * the journey simply goes on.
 */
export function ReviewStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const size = useSceneSize();
  const [busy, setBusy] = useState(false);
  const rate = async () => {
    setBusy(true);
    await askForReviewNow();
    setBusy(false);
    onNext();
  };
  return (
    <StepFrame
      scene={<MascotScene name="star" size={size * 0.9} />}
      title={t("onboarding.journey.review.title")}
      body={t("onboarding.journey.review.body")}
      footer={
        <>
          <PrimaryButton label={t(Platform.OS === "android" ? "onboarding.journey.review.rate.android" : "onboarding.journey.review.rate.ios")} busy={busy} onPress={() => void rate()} />
          <QuietButton label={t("onboarding.journey.notNow")} onPress={onNext} />
        </>
      }
    >
      <View
        className="mt-5 flex-row justify-center gap-2.5"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <WaveStar key={i} index={i} />
        ))}
      </View>
    </StepFrame>
  );
}

function JourneyRow({
  icon,
  label,
  value,
  order,
  last,
  children,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  value?: string;
  order: number;
  last?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Rise order={order}>
      <View className="flex-row gap-3">
        <View className="items-center">
          <IconTile icon={icon} size={34} tone="solid" />
          {last ? null : <View className="w-0.5 flex-1 bg-electric opacity-25 dark:bg-electric-dark" />}
        </View>
        <View className="flex-1 pb-3.5">
          <AppText className="text-[12.5px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {label}
          </AppText>
          {value ? (
            <AppText weight="bold" className="mt-0.5 text-[15px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {value}
            </AppText>
          ) : null}
          {children}
        </View>
      </View>
    </Rise>
  );
}

/** What the person did on the way here, in their own answers. */
export function SummaryStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const { answers } = useJourney();
  const { text } = usePersonalized();
  const emergency = primaryServiceEntry(useEmergencyInfo().entries);
  const next = () => {
    if ((disclaimerAcceptance()?.version ?? 0) >= DISCLAIMER_VERSION) onNext();
    else router.push("/disclaimer");
  };
  return (
    <StepFrame
      scene={<MascotScene name="proud" size={size * 0.62} />}
      title={t("onboarding.journey.summary.title")}
      footer={<PrimaryButton label={t("onboarding.language.continue")} forward onPress={next} />}
    >
      <View className="mt-4">
        <JourneyRow
          icon={{ ios: "ear.fill", android: "hearing" }}
          label={t("onboarding.journey.summary.told")}
          order={2}
        >
          <View className="mt-1 flex-row flex-wrap gap-1.5">
            {answers.worries.map((worry) => (
              <View key={worry} className="flex-row items-center gap-1 rounded-full bg-select px-2 py-0.5 dark:bg-select-dark">
                <SymbolView name={WORRY_ICONS[worry]} size={12} tintColor={palette.electric} />
                <AppText weight="semibold" className="text-[12.5px] text-electric dark:text-electric-dark">
                  {t(`onboarding.journey.worries.${worry}.label`)}
                </AppText>
              </View>
            ))}
          </View>
        </JourneyRow>
        <JourneyRow
          icon={{ ios: "touchid", android: "fingerprint" }}
          label={t("onboarding.journey.summary.sealed")}
          value={t("onboarding.journey.summary.sealedValue")}
          order={3}
        />
        <JourneyRow
          icon={{ ios: "sparkles", android: "auto_awesome" }}
          label={t("onboarding.journey.summary.report")}
          value={t("onboarding.journey.summary.reportValue")}
          order={4}
        />
        <JourneyRow
          icon={{ ios: "checklist", android: "checklist" }}
          label={t("onboarding.journey.summary.plan")}
          value={text.plan[0]?.title}
          order={5}
        />
        <JourneyRow
          icon={{ ios: "phone.fill", android: "call" }}
          label={t("onboarding.journey.summary.number")}
          value={emergency.number}
          order={6}
          last
        />
      </View>
    </StepFrame>
  );
}

const FREE_FEATURES = ["record", "evidence", "numbers", "checklists", "pdf", "nearby"] as const;
const CALCULATOR = ["video", "photos", "voice", "plan"] as const;
type CalculatorItem = (typeof CALCULATOR)[number];

/** Being upfront: what's free, what costs credits, the first one on the house. */
export function PaidStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const format = useBillingFormat();
  const size = useSceneSize();
  const [catalog, setCatalog] = useState<BillingCatalog | "loading" | null>("loading");
  const [on, setOn] = useState<Record<CalculatorItem, boolean>>({
    video: true,
    photos: true,
    voice: true,
    plan: true,
  });

  useEffect(() => {
    let alive = true;
    void fetchBillingCatalog().then((value) => alive && setCatalog(value));
    return () => {
      alive = false;
    };
  }, []);

  const costs =
    catalog && catalog !== "loading"
      ? (() => {
          const report = (media: { videoSeconds?: number; photos?: number; voiceNotes?: number }) =>
            reportCost(
              catalog.pricing,
              { videoSeconds: media.videoSeconds ?? 0, photos: media.photos ?? 0, voiceNotes: media.voiceNotes ?? 0 },
              "analysis",
            );
          return {
            base: report({}).total,
            video: report({ videoSeconds: 60 }).video,
            photos: report({ photos: 3 }).photos,
            voice: report({ voiceNotes: 1 }).voice,
            plan: guidanceCost(catalog.pricing, true),
          };
        })()
      : null;
  const total = costs
    ? costs.base + CALCULATOR.reduce((sum, item) => sum + (on[item] ? costs[item] : 0), 0)
    : 0;

  return (
    <StepFrame
      scene={<MascotScene name="honest" size={size * 0.46} />}
      title={t("onboarding.journey.paid.title")}
      body={t("onboarding.journey.paid.body")}
      footer={<PrimaryButton label={t("onboarding.language.continue")} forward onPress={onNext} />}
    >
      <Rise order={3}>
        <View className="mt-3 flex-row items-center gap-3 rounded-[18px] bg-success-soft p-3 dark:bg-success-soft-dark">
          <SymbolView name={{ ios: "gift.fill", android: "redeem" }} size={24} tintColor={palette.success} />
          <AppText weight="semibold" className="flex-1 text-[14px] leading-[19px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("onboarding.journey.paid.gift")}
          </AppText>
        </View>
      </Rise>
      <Rise order={4}>
        <AppText weight="bold" className="mt-3.5 text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {t("onboarding.journey.paid.freeTitle")}
        </AppText>
        <View className="mt-1.5 flex-row flex-wrap gap-1.5">
          {FREE_FEATURES.map((feature) => (
            <View key={feature} className="flex-row items-center gap-1 rounded-full bg-success-soft px-2 py-1 dark:bg-success-soft-dark">
              <SymbolView name={{ ios: "checkmark", android: "check" }} size={11} weight="bold" tintColor={palette.success} />
              <AppText weight="medium" className="text-[12.5px] text-ink dark:text-ink-dark">
                {t(`onboarding.journey.paid.free.${feature}`)}
              </AppText>
            </View>
          ))}
        </View>
      </Rise>
      {catalog === "loading" ? (
        <SkeletonScreen>
          <View className="mt-3.5">
            <Skeleton height={136} radius={18} />
          </View>
        </SkeletonScreen>
      ) : costs ? (
        <Rise order={5}>
          <View className="mt-3.5 rounded-[18px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
            <View className="flex-row items-center justify-between">
              <AppText weight="bold" className="flex-1 text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {t("onboarding.journey.paid.calculator")}
              </AppText>
              <AppText weight="extrabold" accessibilityLiveRegion="polite" className="text-[18px] text-electric dark:text-electric-dark">
                {t("onboarding.journey.paid.credits", { value: format.count(total) })}
              </AppText>
            </View>
            <AppText className="mt-0.5 text-[12.5px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
              {t("onboarding.journey.paid.base", { value: format.count(costs.base) })}
            </AppText>
            <View className="mt-2 flex-row flex-wrap gap-1.5">
              {CALCULATOR.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on[item] }}
                  onPress={() => {
                    haptic.tick();
                    setOn((now) => ({ ...now, [item]: !now[item] }));
                  }}
                  className={`rounded-full border px-2.5 py-1.5 ${
                    on[item]
                      ? "border-electric bg-select dark:border-electric-dark dark:bg-select-dark"
                      : "border-line dark:border-line-dark"
                  }`}
                >
                  <AppText weight="semibold" className={`text-[12.5px] ${on[item] ? "text-electric dark:text-electric-dark" : "text-muted dark:text-muted-dark"}`}>
                    {t(`onboarding.journey.paid.items.${item}`, { value: format.signed(costs[item]) })}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        </Rise>
      ) : null}
    </StepFrame>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const HOLD_MS = 1300;
const RING = 104;
const RING_R = 46;
const RING_LEN = 2 * Math.PI * RING_R;
const PAUSE_AFTER_SEAL_MS = 900;

/** The commitment before the paywall: press and hold to confirm it. */
export function CommitStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const emergency = primaryServiceEntry(useEmergencyInfo().entries);
  const [sealed, setSealed] = useState(false);
  const fill = useSharedValue(0);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: RING_LEN * (1 - fill.get()) }));
  const breath = useBreath(1800);
  const invite = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.05 * breath.get() }] }));

  const seal = () => {
    haptic.saved();
    setSealed(true);
    setTimeout(onNext, PAUSE_AFTER_SEAL_MS);
  };
  const press = () => {
    if (sealed) return;
    haptic.tick();
    fill.set(
      withTiming(1, { duration: HOLD_MS }, (finished) => {
        if (finished) scheduleOnRN(seal);
      }),
    );
  };
  const release = () => {
    if (sealed || fill.get() >= 1) return;
    fill.set(withTiming(0, { duration: 220 }));
  };
  const pledges = [
    t("onboarding.journey.commit.pledge1"),
    t("onboarding.journey.commit.pledge2", { number: emergency.number }),
    t("onboarding.journey.commit.pledge3"),
  ];

  return (
    <StepFrame
      scene={<MascotScene name="shield" size={size * 0.62} />}
      title={t("onboarding.journey.commit.title")}
      footer={null}
    >
      <View className="mt-3 gap-2">
        {pledges.map((pledge, i) => (
          <Rise key={pledge} order={2 + i}>
            <View className="flex-row gap-2.5">
              <View className="mt-0.5">
                <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={19} tintColor={palette.electric} />
              </View>
              <AppText weight="medium" className="flex-1 text-[15px] leading-[21px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {pledge}
              </AppText>
            </View>
          </Rise>
        ))}
      </View>
      <Rise order={5} style={{ alignItems: "center", paddingTop: 18 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("onboarding.journey.commit.hint")}
          accessibilityState={{ disabled: sealed }}
          accessibilityActions={[{ name: "activate" }]}
          // A screen reader's double tap can't hold: it seals at once.
          onAccessibilityAction={() => {
            if (!sealed) seal();
          }}
          onPressIn={press}
          onPressOut={release}
          style={{ width: RING, height: RING }}
          className="items-center justify-center"
        >
          <Svg width={RING} height={RING} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
            <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={palette.control} strokeWidth={5} fill="none" />
            <AnimatedCircle
              cx={RING / 2}
              cy={RING / 2}
              r={RING_R}
              stroke={sealed ? palette.success : palette.electric}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_LEN}
              animatedProps={ring}
            />
          </Svg>
          <Animated.View
            className={`h-[76px] w-[76px] items-center justify-center rounded-full ${sealed ? "bg-success-soft dark:bg-success-soft-dark" : "bg-select dark:bg-select-dark"}`}
            style={sealed ? undefined : invite}
          >
            {sealed ? (
              <Animated.View entering={ZoomIn.duration(200)}>
                <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={42} tintColor={palette.success} />
              </Animated.View>
            ) : (
              <SymbolView name={{ ios: "hand.tap.fill", android: "touch_app" }} size={38} tintColor={palette.electric} />
            )}
          </Animated.View>
        </Pressable>
        {/* Right under the finger's target, so it's obvious what to do. */}
        <AppText
          weight="semibold"
          accessibilityLiveRegion="polite"
          className="mt-3 text-center text-[15px] text-electric dark:text-electric-dark"
        >
          {t(sealed ? "onboarding.journey.commit.done" : "onboarding.journey.commit.hint")}
        </AppText>
      </Rise>
    </StepFrame>
  );
}
