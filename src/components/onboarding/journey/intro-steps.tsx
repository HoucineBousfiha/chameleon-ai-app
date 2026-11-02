import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useMemo, useState } from "react";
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
import { useLanguage } from "@/i18n";
import { haptic } from "@/lib/haptics";
import { usePalette } from "@/theme/use-palette";

export type StepProps = { onNext: () => void; onBack: () => void };

// The first two screens say the problem, then what the app does about it.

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

const PROMISE: { key: "record" | "understand" | "act"; icon: SymbolViewProps["name"] }[] = [
  { key: "record", icon: { ios: "video.fill", android: "videocam" } },
  { key: "understand", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "act", icon: { ios: "checklist", android: "checklist" } },
];

/** What the app does, in the three steps the practice then walks through. */
export function PromiseStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const size = useSceneSize();
  const number = new Intl.NumberFormat(locale);
  return (
    <StepFrame
      scene={<MascotScene name="camera" size={size * 0.62} />}
      title={t("onboarding.journey.promise.title")}
      body={t("onboarding.journey.promise.body")}
      footer={<PrimaryButton label={t("onboarding.journey.promise.cta")} forward onPress={onNext} />}
    >
      <View className="mt-4">
        {PROMISE.map(({ key, icon }, i) => (
          <Rise key={key} order={3 + i}>
            <View className="flex-row gap-3">
              <View className="items-center">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-electric dark:bg-electric-dark">
                  <SymbolView name={icon} size={19} tintColor={palette.onElectric} />
                </View>
                {i < PROMISE.length - 1 ? (
                  <View className="w-0.5 flex-1 bg-electric opacity-25 dark:bg-electric-dark" />
                ) : null}
              </View>
              <View className="flex-1 pb-4">
                <AppText weight="bold" className="text-[17px] leading-[22px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                  {`${number.format(i + 1)}. ${t(`onboarding.journey.promise.${key}.title`)}`}
                </AppText>
                <AppText className="mt-0.5 text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                  {t(`onboarding.journey.promise.${key}.body`)}
                </AppText>
              </View>
            </View>
          </Rise>
        ))}
      </View>
    </StepFrame>
  );
}
