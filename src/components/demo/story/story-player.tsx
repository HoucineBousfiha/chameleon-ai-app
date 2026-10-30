import { SymbolView } from "expo-symbols";
import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppState,
  Pressable,
  View,
  useWindowDimensions,
  type HostInstance,
} from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { DeviceFrame } from "@/components/demo/story/device-frame";
import { StoryProvider } from "@/components/demo/story/engine";
import { SCENES } from "@/components/demo/story/scenes";
import { AppText } from "@/components/ui/app-text";
import { ChevronBackIcon } from "@/components/ui/icons";
import { loadLottie } from "@/components/ui/lottie-illustration";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { appFileUrl } from "@/lib/imagekit";
import { usePalette } from "@/theme/use-palette";

// Pause on the last frame of a scene before the next one starts (ms).
const HOLD = 700;

/**
 * Plays the demo story: one scene at a time in a device frame, with the
 * story told under it. Plays by itself; Back / Pause / Next take over.
 * With Reduce Motion, each scene shows its final state and Next moves on.
 */
export function StoryPlayer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const { rtl } = useLanguage();
  const window = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [stage, setStage] = useState<{ width: number; height: number } | null>(
    null,
  );
  const rootRef = useRef<HostInstance>(null);

  const scene = SCENES[index];
  const last = index === SCENES.length - 1;
  const t0 = reduceMotion ? scene.duration : 0;
  const clock = useSharedValue(t0);
  const advancing = useSharedValue(false);

  // The analysing scene shows the real analysing illustration: fetch it now.
  useEffect(() => {
    loadLottie(appFileUrl(`/app-assets/report/analyzing-${scheme}.json`)).catch(
      () => undefined,
    );
  }, [scheme]);

  const goTo = (next: number) => {
    const target = Math.min(SCENES.length - 1, Math.max(0, next));
    clock.set(reduceMotion ? SCENES[target].duration : 0);
    advancing.set(false);
    setIndex(target);
  };
  const finished = () => setPlaying(false);
  const autoAdvance = () => goTo(index + 1);

  const tick = useFrameCallback((info) => {
    const dt = info.timeSincePreviousFrame ?? 0;
    const now = clock.get() + dt;
    clock.set(now);
    if (now >= scene.duration + HOLD && !advancing.get()) {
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
    if (!playing && last && clock.get() >= scene.duration) goTo(0);
    setPlaying((p) => !p);
  };

  return (
    <View className="flex-1">
      <Progress index={index} clock={clock} />

      <View className="flex-row items-center justify-between px-4 pt-3">
        <AppText
          weight="semibold"
          className="ms-1 text-[15px] text-muted dark:text-muted-dark"
        >
          {t("demo.title")}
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
        className="flex-1 items-center justify-center py-3"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setStage({ width, height });
        }}
      >
        {stage ? (
          <Animated.View key={scene.key} entering={FadeIn.duration(260)}>
            <DeviceFrame
              screen={{ width: window.width, height: window.height }}
              maxWidth={stage.width - 48}
              maxHeight={stage.height - 24}
              rootRef={rootRef}
              bare={!scene.device}
            >
              <StoryProvider t={clock} root={rootRef}>
                <scene.Component />
              </StoryProvider>
            </DeviceFrame>
          </Animated.View>
        ) : null}
      </View>

      <Animated.View
        key={`caption-${scene.key}`}
        entering={FadeIn.duration(260)}
        className="px-6"
        style={{ minHeight: 118 }}
        accessibilityLiveRegion="polite"
      >
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="text-center text-[22px] leading-[28px] text-ink dark:text-ink-dark"
        >
          {t(`demo.story.scenes.${scene.key}.title`)}
        </AppText>
        <AppText className="mt-2 text-center text-[16px] leading-[23px] text-muted dark:text-muted-dark">
          {t(`demo.story.scenes.${scene.key}.body`)}
        </AppText>
      </Animated.View>

      <View className="flex-row items-center gap-3 px-6 pb-2 pt-4">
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
  children: React.ReactNode;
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

/** One bar per scene, like stories: done, filling, or empty. */
function Progress({
  index,
  clock,
}: {
  index: number;
  clock: ReturnType<typeof useSharedValue<number>>;
}) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.step", {
        current: index + 1,
        total: SCENES.length,
      })}
      className="flex-row gap-1.5 px-4"
    >
      {SCENES.map((scene, i) => (
        <View
          key={scene.key}
          className="h-1 flex-1 overflow-hidden rounded-full bg-control dark:bg-control-dark"
        >
          {i < index ? (
            <View className="flex-1 bg-electric dark:bg-electric-dark" />
          ) : i === index ? (
            <Fill clock={clock} duration={scene.duration} />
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
  clock: ReturnType<typeof useSharedValue<number>>;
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
