import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import { MascotScene, Rise, StepFrame, useSceneSize } from "@/components/onboarding/journey/kit";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { fallbackPersonalization } from "@/lib/onboarding/fallback";
import { setPersonalized, useJourney } from "@/lib/onboarding/journey";
import type { Answers, Personalized, Worry } from "@/lib/onboarding/model";
import { personalizationKey, requestPersonalization } from "@/lib/onboarding/personalize";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

/**
 * The personal text for these answers: the AI's if it has answered for them,
 * else the translated version. `scene` is what the practice steps show.
 */
export function usePersonalized(): { text: Personalized; scene: Worry } {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { answers, personalized, personalizedKey } = useJourney();
  return useMemo(() => {
    if (personalized && personalizedKey === personalizationKey(answers, language)) {
      return { text: personalized, scene: answers.worries[0] ?? "accident" };
    }
    return { text: fallbackPersonalization(t, answers), scene: "accident" };
  }, [answers, language, personalized, personalizedKey, t]);
}

const WORD_MS = 55;

/** Says the text a word at a time, like someone speaking. */
function Spoken({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const words = useMemo(() => text.split(/\s+/), [text]);
  const [shown, setShown] = useState(reduced ? words.length : 0);
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setShown((n) => {
        if (n >= words.length) clearInterval(id);
        return Math.min(words.length, n + 1);
      });
    }, WORD_MS);
    return () => clearInterval(id);
  }, [reduced, words]);
  return (
    <View>
      {/* The whole text, invisible, holds the final height: nothing below moves
          while the words appear. */}
      <AppText
        accessibilityLabel={text}
        className="text-[17px] leading-[25px] opacity-0"
        style={{ textAlign: "left" }}
      >
        {text}
      </AppText>
      <AppText
        accessibilityElementsHidden
        importantForAccessibility="no"
        className="absolute inset-x-0 top-0 text-[17px] leading-[25px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {words.slice(0, shown).join(" ")}
      </AppText>
    </View>
  );
}

function AnswerChips({ answers }: { answers: Answers }) {
  const { t } = useTranslation();
  const labels = [
    ...answers.worries.map((w) => t(`onboarding.journey.worries.${w}.label`)),
    answers.hardest ? t(`onboarding.journey.hardest.${answers.hardest}.label`) : null,
  ].filter((label) => label !== null);
  return (
    <View className="mt-3 flex-row flex-wrap gap-1.5">
      {labels.map((label, i) => (
        <Rise key={label} order={i}>
          <View className="rounded-full bg-select px-2.5 py-1 dark:bg-select-dark">
            <AppText weight="semibold" className="text-[12.5px] text-electric dark:text-electric-dark">
              {label}
            </AppText>
          </View>
        </Rise>
      ))}
    </View>
  );
}

/** Mirrors the answers back: at once as chips, then in the AI's own words. */
export function MirrorStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { language } = useLanguage();
  const size = useSceneSize();
  const { answers, personalizedKey } = useJourney();
  const { country } = useEmergencyInfo();
  const key = personalizationKey(answers, language);
  const [waiting, setWaiting] = useState(personalizedKey !== key);
  const { text } = usePersonalized();

  useEffect(() => {
    if (personalizedKey === key) return;
    let alive = true;
    void requestPersonalization(answers, language, country).then((result) => {
      if (!alive) return;
      if (result) setPersonalized(result, key);
      setWaiting(false);
    });
    return () => {
      alive = false;
    };
    // Once for these answers: a country found later doesn't ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <StepFrame
      // Not a cheer: this person may have just said something hard happened.
      scene={<MascotScene name={waiting ? "listening" : "honest"} size={size * 0.72} />}
      title={waiting ? t("onboarding.journey.mirror.reading") : text.headline}
      footer={
        <PrimaryButton
          label={t("onboarding.journey.mirror.cta")}
          forward
          disabled={waiting}
          onPress={onNext}
        />
      }
    >
      <View className="mt-3 rounded-[20px] border border-line bg-sheet p-4 dark:border-line-dark dark:bg-sheet-dark">
        {waiting ? (
          <SkeletonScreen>
            <SkeletonText lines={4} />
          </SkeletonScreen>
        ) : (
          <Spoken text={text.mirror} />
        )}
        <AnswerChips answers={answers} />
      </View>
      {waiting ? (
        <SkeletonScreen>
          <View className="mt-3 self-center">
            <Skeleton width={200} height={16} radius={8} />
          </View>
        </SkeletonScreen>
      ) : (
        <Rise order={2}>
          <View className="mt-3 flex-row items-center justify-center gap-1.5">
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={13} tintColor={palette.muted} />
            <AppText className="text-[13px] text-muted dark:text-muted-dark">
              {t("onboarding.journey.mirror.note")}
            </AppText>
          </View>
        </Rise>
      )}
    </StepFrame>
  );
}
