import { SymbolView } from "expo-symbols";
import { useIsFocused } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Pressable, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { CHAPTERS } from "@/components/demo/explainer/chapters";
import { ClockProvider } from "@/components/demo/explainer/clock";
import { Stage } from "@/components/demo/explainer/kit";
import { AppText } from "@/components/ui/app-text";
import { ChevronBackIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

// Pause on a chapter's last frame before the next one starts (ms).
const HOLD = 900;

/**
 * Plays "How it works": one chapter at a time on the stage, told in a short
 * caption under it. Plays by itself; Back / Pause / Next take over. With
 * Reduce Motion, each chapter shows its final picture and Next moves on.
 */
export function ExplainerPlayer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl, locale } = useLanguage();
  const reduceMotion = useReducedMotion();

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [stage, setStage] = useState<{ width: number; height: number } | null>(
    null,
  );

  const chapter = CHAPTERS[index];
  const last = index === CHAPTERS.length - 1;
  const clock = useSharedValue(reduceMotion ? chapter.duration : 0);
  const advancing = useSharedValue(false);

  const goTo = (next: number) => {
    const target = Math.min(CHAPTERS.length - 1, Math.max(0, next));
    clock.set(reduceMotion ? CHAPTERS[target].duration : 0);
    advancing.set(false);
    setIndex(target);
  };
  const finished = () => setPlaying(false);
  const autoAdvance = () => goTo(index + 1);

  const tick = useFrameCallback((info) => {
    const now = clock.get() + (info.timeSincePreviousFrame ?? 0);
    clock.set(now);
    if (now >= chapter.duration + HOLD && !advancing.get()) {
      advancing.set(true);
      scheduleOnRN(last ? finished : autoAdvance);
    }
  }, false);

  // Runs only while playing, on screen, with the app in the foreground.
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setAppActive(state === "active"),
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    tick.setActive(playing && !reduceMotion && focused && appActive);
  }, [tick, playing, reduceMotion, focused, appActive]);

  const togglePlay = () => {
    if (!playing && last && clock.get() >= chapter.duration) goTo(0);
    setPlaying((p) => !p);
  };

  return (
    <View className="flex-1">
      <Progress index={index} clock={clock} />

      <View className="flex-row items-center justify-between px-4 pt-3">
        <AppText
          weight="semibold"
          className="ms-1 text-[14px] text-muted dark:text-muted-dark"
        >
          {t("demo.explainer.chapter", {
            current: new Intl.NumberFormat(locale).format(index + 1),
            total: new Intl.NumberFormat(locale).format(CHAPTERS.length),
          })}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("demo.close")}
          hitSlop={8}
          onPress={onClose}
          className="h-10 w-10 items-center justify-center rounded-full border border-line bg-surface active:opacity-80 dark:border-line-dark dark:bg-surface-dark"
        >
          <SymbolView
            name={{ ios: "xmark", android: "close" }}
            size={16}
            tintColor={palette.ink}
          />
        </Pressable>
      </View>

      <View
        className="flex-1 items-center justify-center px-4 py-2"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setStage({ width: width - 32, height: height - 16 });
        }}
      >
        {stage ? (
          <Animated.View key={chapter.key} entering={FadeIn.duration(320)}>
            <ClockProvider t={clock}>
              <Stage width={stage.width} height={stage.height}>
                <chapter.Component />
              </Stage>
            </ClockProvider>
          </Animated.View>
        ) : null}
      </View>

      <Animated.View
        key={`caption-${chapter.key}`}
        entering={FadeIn.duration(320)}
        className="px-6"
        style={{ minHeight: 132 }}
        accessibilityLiveRegion="polite"
      >
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="text-center text-[22px] leading-[28px] text-ink dark:text-ink-dark"
        >
          {t(`demo.explainer.chapters.${chapter.key}.title`)}
        </AppText>
        <AppText className="mt-2 text-center text-[15.5px] leading-[22px] text-muted dark:text-muted-dark">
          {t(`demo.explainer.chapters.${chapter.key}.body`)}
        </AppText>
      </Animated.View>

      <View className="flex-row items-center gap-3 px-6 pb-2 pt-3">
        <RoundButton
          label={t("common.back")}
          disabled={index === 0}
          onPress={() => goTo(index - 1)}
        >
          <ChevronBackIcon color={palette.ink} rtl={rtl} size={20} />
        </RoundButton>
        {reduceMotion ? null : (
          <RoundButton
            label={playing ? t("demo.pause") : t("demo.play")}
            onPress={togglePlay}
          >
            <SymbolView
              name={
                playing
                  ? { ios: "pause.fill", android: "pause" }
                  : { ios: "play.fill", android: "play_arrow" }
              }
              size={18}
              tintColor={palette.ink}
            />
          </RoundButton>
        )}
        <View className="flex-1">
          <PrimaryButton
            label={last ? t("demo.start") : t("onboarding.next")}
            forward={!last}
            onPress={last ? onClose : () => goTo(index + 1)}
          />
        </View>
      </View>
    </View>
  );
}

function RoundButton({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="h-[50px] w-[50px] items-center justify-center rounded-full border border-line bg-surface active:opacity-80 dark:border-line-dark dark:bg-surface-dark"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      {children}
    </Pressable>
  );
}

/** One bar per chapter: done, filling, or empty. */
function Progress({
  index,
  clock,
}: {
  index: number;
  clock: SharedValue<number>;
}) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.step", {
        current: index + 1,
        total: CHAPTERS.length,
      })}
      className="flex-row gap-1.5 px-4"
    >
      {CHAPTERS.map((chapter, i) => (
        <View
          key={chapter.key}
          className="h-1 flex-1 overflow-hidden rounded-full bg-control dark:bg-control-dark"
        >
          {i < index ? (
            <View className="flex-1 bg-electric dark:bg-electric-dark" />
          ) : i === index ? (
            <Fill clock={clock} duration={chapter.duration} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function Fill({
  clock,
  duration,
}: {
  clock: SharedValue<number>;
  duration: number;
}) {
  const style = useAnimatedStyle(() => ({
    width: `${Math.min(100, (clock.get() / duration) * 100)}%`,
  }));
  return (
    <Animated.View
      className="h-full bg-electric dark:bg-electric-dark"
      style={style}
    />
  );
}
