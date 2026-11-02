import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, useWindowDimensions, View, type HostInstance } from "react-native";
import Animated, { FadeIn, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Defs, Mask, Rect as SvgRect } from "react-native-svg";

import { useBreath } from "@/components/onboarding/journey/kit";
import { AppText } from "@/components/ui/app-text";
import { ChevronBackIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

// The practice's one teaching device: everything dims except the control to use,
// and a card says what it is and what to do. The control under the hole is the
// real thing and takes the real tap, so people learn by doing it.

export type Rect = { x: number; y: number; width: number; height: number };

/** How long a page's slide-in lasts: measuring during it would be off. */
const PAGE_SETTLE_MS = 340;
const HOLE_PADDING = 8;
const CARD_GAP = 14;
const GUTTER = 16;

function Anchor({
  version,
  onRect,
  children,
}: {
  version: unknown;
  onRect: (rect: Rect) => void;
  children: ReactNode;
}) {
  const ref = useRef<HostInstance>(null);
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width > 0) onRect({ x, y, width, height });
    });
  }, [onRect]);
  useEffect(() => {
    measure();
    const id = setTimeout(measure, PAGE_SETTLE_MS);
    return () => clearTimeout(id);
  }, [measure, version]);
  return (
    <View ref={ref} collapsable={false} onLayout={measure}>
      {children}
    </View>
  );
}

/** Marks parts of a screen, and knows where each one is in the window. */
export function useAnchors<Name extends string>(version: unknown) {
  const [rects, setRects] = useState<Partial<Record<Name, Rect>>>({});
  const anchor = (name: Name, node: ReactNode) => (
    <Anchor
      version={version}
      onRect={(rect) =>
        setRects((now) => {
          const was = now[name];
          return was &&
            was.x === rect.x &&
            was.y === rect.y &&
            was.width === rect.width &&
            was.height === rect.height
            ? now
            : { ...now, [name]: rect };
        })
      }
    >
      {node}
    </Anchor>
  );
  return { rects, anchor };
}

export const CHAPTERS = ["record", "understand", "act"] as const;
export type Chapter = (typeof CHAPTERS)[number];

/** Where the practice is: the three things the person was promised. */
export function ChapterTrack({ current }: { current: Chapter }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const at = CHAPTERS.indexOf(current);
  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.journey.run.chapterA11y", {
        current: at + 1,
        total: CHAPTERS.length,
        name: t(`onboarding.journey.chapters.${current}`),
      })}
      className="flex-1 flex-row items-center gap-1.5"
    >
      {CHAPTERS.map((chapter, i) => {
        const done = i < at;
        const on = i === at;
        return (
          <View key={chapter} className="flex-row items-center gap-1">
            <View
              className={`h-[18px] w-[18px] items-center justify-center rounded-full ${
                done
                  ? "bg-success dark:bg-success-dark"
                  : on
                    ? "bg-electric dark:bg-electric-dark"
                    : "bg-control dark:bg-control-dark"
              }`}
            >
              {done ? (
                <SymbolView name={{ ios: "checkmark", android: "check" }} size={10} weight="bold" tintColor={palette.onElectric} />
              ) : (
                <AppText weight="bold" className="text-[11px] text-on-electric dark:text-on-electric-dark">
                  {new Intl.NumberFormat(locale).format(i + 1)}
                </AppText>
              )}
            </View>
            {on ? (
              <AppText weight="bold" numberOfLines={1} className="text-[13px] text-ink dark:text-ink-dark">
                {t(`onboarding.journey.chapters.${chapter}`)}
              </AppText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Leaves out the top of a section: its margin and divider aren't the thing to look at. */
export const trimTop = (rect: Rect | undefined, by: number) =>
  rect ? { ...rect, y: rect.y + by, height: rect.height - by } : rect;

const Blocker = ({ style }: { style: object }) => (
  <View
    style={[{ position: "absolute" }, style]}
    // Swallows the touch: only the highlighted control answers.
    onStartShouldSetResponder={() => true}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  />
);

/** A physical x, whichever way the layout runs (React Native swaps left and right in RTL). */
const fromLeft = (x: number) => (I18nManager.isRTL ? { right: x } : { left: x });
const fromRight = (x: number) => (I18nManager.isRTL ? { left: x } : { right: x });

export function Spotlight({
  target,
  radius = 18,
  chapter,
  title,
  body,
  action,
  dim = 0.62,
  cardAt,
  onBack,
  onSkip,
}: {
  /** What to light up; null dims everything. */
  target?: Rect | null;
  radius?: number;
  chapter: Chapter;
  title: string;
  body: string;
  /** A button on the card, when there's nothing to do on the screen itself. */
  action?: { label: string; onPress: () => void };
  /** How dark everything else gets (the camera is dark already). */
  dim?: number;
  /** Pins the card here, for screens whose controls must all stay in view. */
  cardAt?: { top: number } | { bottom: number };
  /** The screen's own back button is under the dimming. */
  onBack: () => void;
  onSkip: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const { width: W, height: H } = useWindowDimensions();
  const breath = useBreath(1100);
  const ring = useAnimatedStyle(() => ({
    opacity: 1 - 0.65 * breath.get(),
    transform: [{ scale: 1 + 0.035 * breath.get() }],
  }));

  const hole = target
    ? {
        x: Math.max(0, target.x - HOLE_PADDING),
        y: Math.max(0, target.y - HOLE_PADDING),
        width: Math.min(W, target.width + HOLE_PADDING * 2),
        height: target.height + HOLE_PADDING * 2,
      }
    : null;
  // The card goes on the side with more room.
  const above = hole ? hole.y + hole.height / 2 > H / 2 : false;

  return (
    <View style={{ position: "absolute", top: 0, left: 0, width: W, height: H }} pointerEvents="box-none">
      <View style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
        <Svg width={W} height={H}>
          <Defs>
            <Mask id="spotlight">
              <SvgRect x={0} y={0} width={W} height={H} fill="white" />
              {hole ? (
                <SvgRect x={hole.x} y={hole.y} width={hole.width} height={hole.height} rx={radius} fill="black" />
              ) : null}
            </Mask>
          </Defs>
          <SvgRect x={0} y={0} width={W} height={H} fill={palette.camera} opacity={dim} mask="url(#spotlight)" />
        </Svg>
      </View>

      {hole ? (
        <>
          <Blocker style={{ top: 0, left: 0, right: 0, height: hole.y }} />
          <Blocker style={{ top: hole.y + hole.height, left: 0, right: 0, bottom: 0 }} />
          <Blocker style={{ top: hole.y, height: hole.height, ...fromLeft(0), width: hole.x }} />
          <Blocker style={{ top: hole.y, height: hole.height, ...fromRight(0), width: W - hole.x - hole.width }} />
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                top: hole.y,
                ...fromLeft(hole.x),
                width: hole.width,
                height: hole.height,
                borderRadius: radius,
                borderWidth: 2.5,
                borderColor: palette.onElectric,
              },
              ring,
            ]}
          />
        </>
      ) : (
        <Blocker style={{ top: 0, left: 0, right: 0, bottom: 0 }} />
      )}

      <Animated.View
        key={title}
        entering={FadeIn.duration(220)}
        accessibilityViewIsModal={false}
        className="rounded-[22px] bg-sheet p-4 dark:bg-sheet-dark"
        style={[
          { position: "absolute", left: GUTTER, right: GUTTER },
          cardAt
            ? cardAt
            : hole
            ? above
              ? { bottom: H - hole.y + CARD_GAP }
              : { top: hole.y + hole.height + CARD_GAP }
            : { top: H * 0.3 },
        ]}
      >
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            hitSlop={12}
            onPress={onBack}
            className="active:opacity-60"
          >
            <ChevronBackIcon color={palette.muted} rtl={rtl} size={16} />
          </Pressable>
          <ChapterTrack current={chapter} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("onboarding.journey.run.skipA11y")}
            hitSlop={10}
            onPress={onSkip}
            className="active:opacity-60"
          >
            <AppText weight="semibold" className="text-[13px] text-muted dark:text-muted-dark">
              {t("onboarding.journey.run.skip")}
            </AppText>
          </Pressable>
        </View>
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          className="mt-2.5 text-[20px] leading-[25px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left", letterSpacing: -0.3 }}
        >
          {title}
        </AppText>
        <AppText className="mt-1 text-[15px] leading-[21px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {body}
        </AppText>
        {action ? (
          <View className="mt-3">
            <PrimaryButton label={action.label} onPress={action.onPress} />
          </View>
        ) : (
          <View className="mt-2.5 flex-row items-center gap-1.5">
            <SymbolView name={{ ios: "hand.tap.fill", android: "touch_app" }} size={15} tintColor={palette.electric} />
            <AppText weight="semibold" className="flex-1 text-[14px] text-electric dark:text-electric-dark" style={{ textAlign: "left" }}>
              {t("onboarding.journey.run.tapHint")}
            </AppText>
          </View>
        )}
      </Animated.View>
    </View>
  );
}
