import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";

import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import {
  IconTile,
  MascotScene,
  Rise,
  StepFrame,
  useSceneSize,
} from "@/components/onboarding/journey/kit";
import { WORRY_ICONS } from "@/components/onboarding/journey/presentation";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { haptic } from "@/lib/haptics";
import { setAnswers, useJourney } from "@/lib/onboarding/journey";
import { HARDEST, HISTORY, WORRIES, type Hardest, type History, type Worry } from "@/lib/onboarding/model";
import { usePalette } from "@/theme/use-palette";

// Three questions. Every answer gets its reply at once, and that reply is what
// the app does about it: the questions sell the app by listening.

function Check({ on }: { on: boolean }) {
  const { palette } = usePalette();
  return (
    <View
      className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
        on ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark" : "border-control dark:border-control-dark"
      }`}
    >
      {on ? (
        <Animated.View entering={ZoomIn.duration(160)}>
          <SymbolView name={{ ios: "checkmark", android: "check" }} size={13} weight="bold" tintColor={palette.onElectric} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The app's answer to what the person just said, pinned above the main button:
 * always in view, whatever the screen size. Its space is kept before the first
 * answer, so the button doesn't move.
 */
function Reply({ text }: { text: string | null }) {
  const { palette } = usePalette();
  return (
    <View className="mb-3 min-h-[60px] justify-end">
      {text ? (
        <Animated.View
          key={text}
          entering={FadeIn.duration(220)}
          accessibilityLiveRegion="polite"
          className="flex-row items-start gap-2 rounded-[14px] bg-select px-3 py-2.5 dark:bg-select-dark"
        >
          <View className="mt-0.5">
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={15} tintColor={palette.electric} />
          </View>
          <AppText
            weight="medium"
            className="flex-1 text-[14px] leading-[19px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {text}
          </AppText>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Multiple choice: the situations that matter to this person. */
export function WorriesStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { answers } = useJourney();
  const size = useSceneSize();
  const picked = answers.worries;
  const toggle = (worry: Worry) => {
    haptic.tick();
    setAnswers({
      worries: picked.includes(worry) ? picked.filter((w) => w !== worry) : [...picked, worry],
    });
  };
  const last = picked.at(-1);

  return (
    <StepFrame
      scene={<MascotScene name="listening" size={size * 0.56} />}
      title={t("onboarding.journey.worries.title")}
      body={t("onboarding.journey.worries.body")}
      footer={
        <>
          <Reply text={last ? t(`onboarding.journey.worries.${last}.reply`) : null} />
          <PrimaryButton
            label={t("onboarding.language.continue")}
            forward
            disabled={picked.length === 0}
            onPress={onNext}
          />
        </>
      }
    >
      <View className="mt-4 flex-row flex-wrap justify-between gap-y-2.5">
        {WORRIES.map((worry, i) => {
          const on = picked.includes(worry);
          return (
            <Rise key={worry} order={2 + i} style={{ width: "48.5%" }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(`onboarding.journey.worries.${worry}.label`)}
                onPress={() => toggle(worry)}
                className={`min-h-[64px] flex-row items-center gap-2.5 rounded-[18px] border p-2.5 active:opacity-80 ${
                  on
                    ? "border-electric bg-sheet dark:border-electric-dark dark:bg-sheet-dark"
                    : "border-line bg-surface dark:border-line-dark dark:bg-surface-dark"
                }`}
              >
                <IconTile icon={WORRY_ICONS[worry]} size={36} tone={on ? "solid" : "soft"} />
                <AppText
                  weight="semibold"
                  className="flex-1 text-[14px] leading-[18px] text-ink dark:text-ink-dark"
                  style={{ textAlign: "left" }}
                >
                  {t(`onboarding.journey.worries.${worry}.label`)}
                </AppText>
              </Pressable>
            </Rise>
          );
        })}
      </View>
    </StepFrame>
  );
}

const HARDEST_ICONS: Record<Hardest, SymbolViewProps["name"]> = {
  what_to_do: { ios: "signpost.right.fill", android: "signpost" },
  proof: { ios: "touchid", android: "fingerprint" },
  rights: { ios: "building.columns.fill", android: "account_balance" },
  calm: { ios: "wind", android: "air" },
  paperwork: { ios: "doc.text.fill", android: "description" },
};

function ChoiceRow({
  label,
  icon,
  on,
  tone,
  onPress,
}: {
  label: string;
  icon: SymbolViewProps["name"];
  on: boolean;
  tone?: "danger";
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole={tone === "danger" ? "button" : "radio"}
      accessibilityState={tone === "danger" ? undefined : { checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      className={`flex-row items-center gap-3 rounded-[18px] border p-2.5 active:opacity-80 ${
        on
          ? "border-electric bg-sheet dark:border-electric-dark dark:bg-sheet-dark"
          : "border-line bg-surface dark:border-line-dark dark:bg-surface-dark"
      }`}
    >
      <IconTile icon={icon} size={36} tone={tone ?? (on ? "solid" : "soft")} />
      <AppText
        weight="semibold"
        className="flex-1 text-[15px] leading-[20px]"
        style={{ textAlign: "left", color: tone === "danger" ? palette.danger : palette.ink }}
      >
        {label}
      </AppText>
      {tone === "danger" ? null : <Check on={on} />}
    </Pressable>
  );
}

export function HardestStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { answers } = useJourney();
  const size = useSceneSize();
  return (
    <StepFrame
      scene={<MascotScene name="worried" size={size * 0.46} />}
      title={t("onboarding.journey.hardest.title")}
      body={t("onboarding.journey.hardest.body")}
      footer={
        <>
          <Reply text={answers.hardest ? t(`onboarding.journey.hardest.${answers.hardest}.reply`) : null} />
          <PrimaryButton
            label={t("onboarding.language.continue")}
            forward
            disabled={!answers.hardest}
            onPress={onNext}
          />
        </>
      }
    >
      <View accessibilityRole="radiogroup" className="mt-4 gap-2">
        {HARDEST.map((choice, i) => (
          <Rise key={choice} order={2 + i}>
            <ChoiceRow
              label={t(`onboarding.journey.hardest.${choice}.label`)}
              icon={HARDEST_ICONS[choice]}
              on={answers.hardest === choice}
              onPress={() => {
                haptic.tick();
                setAnswers({ hardest: choice });
              }}
            />
          </Rise>
        ))}
      </View>
    </StepFrame>
  );
}

const HISTORY_ICONS: Record<History, SymbolViewProps["name"]> = {
  recent: { ios: "clock.fill", android: "schedule" },
  past: { ios: "calendar", android: "calendar_month" },
  never: { ios: "checkmark.shield.fill", android: "verified_user" },
};

export function HistoryStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { answers } = useJourney();
  const size = useSceneSize();
  return (
    <StepFrame
      scene={<MascotScene name="honest" size={size * 0.56} />}
      title={t("onboarding.journey.history.title")}
      body={t("onboarding.journey.history.body")}
      footer={
        <>
          <Reply text={answers.history ? t(`onboarding.journey.history.${answers.history}.reply`) : null} />
          <PrimaryButton
            label={t("onboarding.language.continue")}
            forward
            disabled={!answers.history}
            onPress={onNext}
          />
        </>
      }
    >
      <View accessibilityRole="radiogroup" className="mt-4 gap-2">
        {HISTORY.map((choice, i) => (
          <Rise key={choice} order={2 + i}>
            <ChoiceRow
              label={t(`onboarding.journey.history.${choice}.label`)}
              icon={HISTORY_ICONS[choice]}
              on={answers.history === choice}
              onPress={() => {
                haptic.tick();
                setAnswers({ history: choice });
              }}
            />
          </Rise>
        ))}
        {/* Not an answer: the way out to the camera, right now. */}
        <Rise order={6}>
          <ChoiceRow
            label={t("onboarding.journey.happeningNow")}
            icon={{ ios: "exclamationmark.triangle.fill", android: "warning" }}
            tone="danger"
            on={false}
            onPress={() => router.push("/record")}
          />
        </Rise>
      </View>
    </StepFrame>
  );
}
