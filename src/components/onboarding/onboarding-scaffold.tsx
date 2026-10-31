import { SymbolView } from "expo-symbols";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { EmergencyCallButton } from "@/components/onboarding/emergency-call-button";
import {
  ILLUSTRATION_ASPECT,
  OnboardingIllustration,
  type IllustrationName,
} from "@/components/onboarding/onboarding-illustration";
import { useIntro } from "@/components/splash/intro";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { ChevronBackIcon } from "@/components/ui/icons";
import { StepDots } from "@/components/ui/step-dots";
import { useLanguage } from "@/i18n";
import {
  trackOnboardingStarted,
  trackStepViewed,
} from "@/lib/events/onboarding";
import { usePalette } from "@/theme/use-palette";

const H_PADDING = 30;
const MAX_ILLUSTRATION_WIDTH = 340;
// The intro screens after the language picker.
const INTRO_STEPS = 2;

type OnboardingScaffoldProps = {
  /** 1-based position among the intro screens. */
  step: number;
  illustration: IllustrationName;
  title: string;
  body: string;
  children?: ReactNode;
  /** The main action, pinned above the bottom edge. */
  footer: ReactNode;
};

/**
 * Shared layout of the intro screens, in the language picker's style. It never
 * scrolls: the logo, text and footer keep their size, and the illustration
 * takes the height that is left (so it shrinks on small phones).
 */
export function OnboardingScaffold({
  step,
  illustration,
  title,
  body,
  children,
  footer,
}: OnboardingScaffoldProps) {
  const insets = useSafeAreaInsets();
  const { interactive } = useIntro();

  // Each intro screen is named like its illustration: "capture", "guide".
  useFocusEffect(
    useCallback(() => {
      trackOnboardingStarted();
      trackStepViewed(illustration);
    }, [illustration]),
  );

  const [slot, setSlot] = useState<{ width: number; height: number } | null>(
    null,
  );
  const illustrationWidth = slot
    ? Math.min(
        slot.width,
        MAX_ILLUSTRATION_WIDTH,
        slot.height / ILLUSTRATION_ASPECT,
      )
    : 0;

  return (
    <View className="flex-1" pointerEvents={interactive ? "auto" : "none"}>
      <OrganicBackground flow="first" />

      <TopBar paddingTop={insets.top + 6} />

      <View className="flex-1" style={{ paddingHorizontal: H_PADDING }}>
        {/* The space between the logo and the text; the illustration is centred in it. */}
        <Reveal slot={0} style={{ flex: 1, marginTop: 24, marginBottom: 20 }}>
          <View
            className="flex-1 items-center justify-center"
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setSlot({ width, height });
            }}
          >
            {illustrationWidth > 0 ? (
              <OnboardingIllustration
                name={illustration}
                width={illustrationWidth}
              />
            ) : null}
          </View>
        </Reveal>

        <Reveal slot={1}>
          <AppText
            weight="extrabold"
            accessibilityRole="header"
            className="text-[32px] leading-[38px] text-ink dark:text-ink-dark"
            // `left` is the reading start: React Native swaps it in RTL layouts.
            style={{ textAlign: "left", letterSpacing: -0.5 }}
          >
            {title}
          </AppText>
        </Reveal>

        <Reveal slot={2}>
          <AppText
            className="mt-3 text-[17px] leading-[25px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {body}
          </AppText>
        </Reveal>

        {children ? (
          <Reveal slot={3}>
            <View className="mt-6">{children}</View>
          </Reveal>
        ) : null}
      </View>

      <View
        style={{
          paddingHorizontal: H_PADDING,
          paddingTop: 28,
          paddingBottom: insets.bottom + 16,
        }}
      >
        <Reveal slot={4}>
          <View className="mb-4">
            <StepDots step={step} total={INTRO_STEPS} />
          </View>
          {footer}
          <DemoLink />
        </Reveal>
      </View>
    </View>
  );
}

/**
 * Back is always available. Reopened mid-onboarding, the app starts on the
 * first intro screen with nothing below it: go to the language picker then
 * (its `animationTypeForReplace: "pop"` makes that look like going back).
 */
function goBackInOnboarding() {
  if (router.canGoBack()) router.back();
  else router.replace("/language");
}

function TopBar({ paddingTop }: { paddingTop: number }) {
  const { t } = useTranslation();
  const { rtl } = useLanguage();
  const { palette } = usePalette();

  return (
    <View style={{ paddingTop }} className="flex-row items-start px-5">
      {/* Equal side slots keep the logo centred. */}
      <View className="w-[76px] items-start">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          hitSlop={8}
          onPress={goBackInOnboarding}
          className="h-11 w-11 items-center justify-center rounded-full border border-line bg-surface active:opacity-80 dark:border-line-dark dark:bg-surface-dark"
        >
          <ChevronBackIcon color={palette.ink} rtl={rtl} size={20} />
        </Pressable>
      </View>

      <View className="flex-1 items-center">
        {/* Same stacked logo as the language picker. */}
        <BrandLockup variant="stacked" />
      </View>

      <View className="w-[76px] items-end">
        <EmergencyCallButton />
      </View>
    </View>
  );
}

/** Opens "How it works", the illustrated walkthrough of the app. */
function DemoLink() {
  const { t } = useTranslation();
  const { palette } = usePalette();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("onboarding.watchDemo")}
      hitSlop={6}
      onPress={() => router.push("/demo")}
      className="mt-3 h-10 flex-row items-center justify-center gap-2 self-center active:opacity-60"
    >
      <SymbolView
        name={{ ios: "play.circle.fill", android: "play_circle" }}
        size={18}
        tintColor={palette.electric}
      />
      <AppText
        weight="semibold"
        className="text-[15px] text-electric dark:text-electric-dark"
      >
        {t("onboarding.watchDemo")}
      </AppText>
    </Pressable>
  );
}
