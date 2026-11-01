import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, ZoomOut } from "react-native-reanimated";

import {
  MascotScene,
  QuietButton,
  Rise,
  StepFrame,
  useBreath,
  useSceneSize,
} from "@/components/onboarding/journey/kit";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { entryIcon, entryTitle } from "@/lib/emergency-presentation";
import { haptic } from "@/lib/haptics";
import { countryName } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

export type StepProps = { onNext: () => void };

// The first three screens frame the problem, the answer, and something real
// right away: the emergency numbers for where the person is.

/** Where each question floats around the mascot, as parts of the scene. */
const BUBBLES = [
  { left: 0, top: "2%", delay: 0 },
  { right: 0, top: "0%", delay: 500 },
  { left: 0, top: "42%", delay: 900 },
  { right: 0, top: "40%", delay: 300 },
  { left: 0, right: 0, bottom: 0, alignItems: "center", delay: 700 },
] as const;

function Bubble({
  label,
  place,
  onPop,
}: {
  label: string;
  place: (typeof BUBBLES)[number];
  onPop: () => void;
}) {
  const { palette } = usePalette();
  const { delay, ...position } = place;
  const breath = useBreath(2800, delay);
  const jitter = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 * breath.get() }],
  }));
  return (
    <Animated.View
      entering={FadeIn.delay(180 + delay / 2).duration(320)}
      exiting={ZoomOut.duration(180)}
      style={[{ position: "absolute" }, position]}
    >
      <Animated.View style={[{ maxWidth: 118 }, jitter]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPop}
          hitSlop={6}
          className="rounded-[14px] border border-line bg-sheet px-2.5 py-1.5 active:opacity-70 dark:border-line-dark dark:bg-sheet-dark"
          style={{
            shadowColor: palette.shadow,
            shadowOpacity: 1,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 3,
          }}
        >
          <AppText weight="semibold" className="text-center text-[12.5px] leading-[16px] text-ink dark:text-ink-dark">
            {label}
          </AppText>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Problem: the blank mind. The person clears the questions away with taps. */
export function MomentStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const size = useSceneSize();
  const questions = useMemo(
    () => (["q1", "q2", "q3", "q4", "q5"] as const).map((q) => t(`onboarding.journey.moment.${q}`)),
    [t],
  );
  const [left, setLeft] = useState(() => questions.map((_, i) => i));
  const pop = (i: number) => {
    haptic.tick();
    setLeft((now) => now.filter((n) => n !== i));
  };
  const clear = left.length === 0;

  return (
    <StepFrame
      scene={
        <View style={{ height: size * 1.22, justifyContent: "center" }}>
          <MascotScene name={clear ? "camera" : "worried"} size={size * 0.72} />
          {left.map((i) => (
            <Bubble key={i} label={questions[i]} place={BUBBLES[i]} onPop={() => pop(i)} />
          ))}
        </View>
      }
      title={t("onboarding.journey.moment.title")}
      body={t("onboarding.journey.moment.body")}
      footer={
        <>
          <AppText
            weight="semibold"
            className="mb-3 text-center text-[14px] text-electric dark:text-electric-dark"
          >
            {t(clear ? "onboarding.journey.moment.cleared" : "onboarding.journey.moment.hint")}
          </AppText>
          <PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />
          {/* Someone installing this mid-incident shouldn't sit through a story. */}
          <QuietButton
            label={t("onboarding.journey.happeningNow")}
            tone="danger"
            onPress={() => router.push("/record")}
          />
        </>
      }
    />
  );
}

const PROMISE: { key: "proof" | "clarity" | "steps"; icon: SymbolViewProps["name"] }[] = [
  { key: "proof", icon: { ios: "touchid", android: "fingerprint" } },
  { key: "clarity", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "steps", icon: { ios: "checklist", android: "checklist" } },
];
const PROMISE_BEAT_MS = 2600;

/** Answer: the three things the moment turns into, lit in turn; tap to stay on one. */
export function PromiseStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held) return;
    const id = setInterval(() => setActive((i) => (i + 1) % PROMISE.length), PROMISE_BEAT_MS);
    return () => clearInterval(id);
  }, [held]);

  const { key: activeKey } = PROMISE[active];
  return (
    <StepFrame
      scene={<MascotScene name="camera" size={size * 0.9} />}
      title={t("onboarding.journey.promise.title")}
      body={t("onboarding.journey.promise.body")}
      footer={<PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />}
    >
      {/* Three fixed tiles and a caption with its space kept: as they take turns,
          nothing on the screen moves. */}
      <Rise order={3}>
        <View className="mt-4 flex-row gap-2">
          {PROMISE.map(({ key, icon }, i) => {
            const on = i === active;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.tick();
                  setHeld(true);
                  setActive(i);
                }}
                className={`flex-1 items-center rounded-[18px] border px-1.5 py-2.5 ${
                  on
                    ? "border-electric bg-sheet dark:border-electric-dark dark:bg-sheet-dark"
                    : "border-line bg-surface dark:border-line-dark dark:bg-surface-dark"
                }`}
              >
                <View
                  className={`h-10 w-10 items-center justify-center rounded-full ${
                    on ? "bg-electric dark:bg-electric-dark" : "bg-select dark:bg-select-dark"
                  }`}
                >
                  <SymbolView name={icon} size={20} tintColor={on ? palette.onElectric : palette.electric} />
                </View>
                <AppText
                  weight="bold"
                  numberOfLines={2}
                  className="mt-1.5 text-center text-[13px] leading-[17px] text-ink dark:text-ink-dark"
                >
                  {t(`onboarding.journey.promise.${key}.title`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <View className="mt-2.5 min-h-[62px]">
          <Animated.View key={activeKey} entering={FadeIn.duration(240)}>
            <AppText
              className="text-center text-[15px] leading-[20px] text-muted dark:text-muted-dark"
              accessibilityLiveRegion="polite"
            >
              {t(`onboarding.journey.promise.${activeKey}.body`)}
            </AppText>
          </Animated.View>
        </View>
      </Rise>
    </StepFrame>
  );
}

const SHOWN_NUMBERS = 3;

/** Something real in the first seconds: this country's emergency numbers. */
export function WorldStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { language } = useLanguage();
  const size = useSceneSize();
  const info = useEmergencyInfo();
  const country = info.country ? countryName(info.country, language) : null;

  return (
    <StepFrame
      scene={<MascotScene name="globe" size={size} />}
      title={
        country
          ? t("onboarding.journey.world.titleKnown", { country })
          : t("onboarding.journey.world.titleUnknown")
      }
      body={t("onboarding.journey.world.body")}
      footer={<PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />}
    >
      {info.loading ? (
        <SkeletonScreen>
          <View className="mt-4 flex-row gap-2.5">
            {Array.from({ length: SHOWN_NUMBERS }, (_, i) => (
              <View key={i} className="flex-1">
                <Skeleton height={92} radius={18} />
              </View>
            ))}
          </View>
        </SkeletonScreen>
      ) : (
        <View className="mt-4 flex-row gap-2.5">
          {info.strip.slice(0, SHOWN_NUMBERS).map((entry, i) => (
            <Rise key={entry.id} order={3 + i} style={{ flex: 1 }}>
              {/* Shown, not dialled: a stray tap here must never call anyone. */}
              <View
                accessible
                className="items-center rounded-[18px] border border-line bg-sheet px-1.5 py-3 dark:border-line-dark dark:bg-sheet-dark"
              >
                <SymbolView name={entryIcon(entry)} size={19} tintColor={palette.danger} />
                <AppText weight="extrabold" className="mt-1.5 text-[22px] text-ink dark:text-ink-dark">
                  {entry.number}
                </AppText>
                <AppText numberOfLines={1} className="mt-0.5 text-[12px] text-muted dark:text-muted-dark">
                  {entryTitle(t, entry)}
                </AppText>
              </View>
            </Rise>
          ))}
        </View>
      )}
      <Rise order={7}>
        <AppText className="mt-3 text-center text-[13px] text-muted dark:text-muted-dark">
          {t("onboarding.journey.world.note")}
        </AppText>
      </Rise>
    </StepFrame>
  );
}

