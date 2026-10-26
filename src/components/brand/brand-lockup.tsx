import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View, type HostInstance } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import {
  WORDMARK_NAME,
  TAGLINE_CENTER_OFFSET,
  WORDMARK_TAGLINE,
  WORDMARK_VIEWBOX,
} from "@/components/brand/chameleon-wordmark";
import { BLOOM_TIMELINE as T } from "@/components/splash/bloom-config";
import {
  easeOutBack,
  easeOutQuint,
  progress,
} from "@/components/splash/bloom-geometry";
import { useIntro } from "@/components/splash/intro";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

type Variant = "stacked" | "horizontal";

// Sizes in pt, from design/language-picker-screen.png (stacked) and the Home
// header in design/splash/bloom-splash.html (horizontal).
const SIZES: Record<Variant, { mark: number; wordmark: number; gap: number }> =
  {
    stacked: { mark: 64, wordmark: 172, gap: 2 },
    horizontal: { mark: 44, wordmark: 118, gap: 8 },
  };

/**
 * Symbol + wordmark. Where the Bloom splash lands: it registers its pupil as
 * the flight target, regrows its facets around it and wipes the wordmark in.
 * The mark always faces right, in RTL too (logo guideline).
 */
export function BrandLockup({ variant }: { variant: Variant }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const size = SIZES[variant];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("brand.a11yLabel")}
      style={[
        styles.row,
        variant === "stacked" ? styles.stacked : styles.horizontal,
        { gap: size.gap },
      ]}
    >
      <LockupMark size={size.mark} color={palette.logo} />
      <Wordmark
        width={size.wordmark}
        color={palette.logo}
        wipeFromRight={rtl}
        centerTagline={variant === "stacked"}
      />
    </View>
  );
}

function LockupMark({ size, color }: { size: number; color: string }) {
  const { time, pupilTarget } = useIntro();
  const ref = useRef<HostInstance>(null);
  const scale = size / MARK_VIEWBOX;
  const pupilSize = 2 * MARK_PUPIL_RADIUS * scale;

  const pupilStyle = useAnimatedStyle(() => ({
    opacity: time.get() < T.pupilHandOff ? 0 : 1,
  }));

  return (
    <View
      ref={ref}
      style={{ width: size, height: size }}
      onLayout={() => {
        ref.current?.measureInWindow((x, y) => {
          pupilTarget.set({
            x: x + MARK_EYE.x * scale,
            y: y + MARK_EYE.y * scale,
            size: pupilSize,
          });
        });
      }}
    >
      {MARK_FACETS.map((d, i) => (
        <Facet key={i} index={i} d={d} size={size} color={color} />
      ))}
      <Animated.View
        style={[
          styles.pupil,
          {
            left: MARK_EYE.x * scale - pupilSize / 2,
            top: MARK_EYE.y * scale - pupilSize / 2,
            width: pupilSize,
            height: pupilSize,
            backgroundColor: color,
          },
          pupilStyle,
        ]}
      />
    </View>
  );
}

function Facet({
  index,
  d,
  size,
  color,
}: {
  index: number;
  d: string;
  size: number;
  color: string;
}) {
  const { time } = useIntro();
  const start = T.lockupFacetStart + index * T.lockupFacetStagger;
  const scale = size / MARK_VIEWBOX;

  const style = useAnimatedStyle(() => {
    const g = easeOutBack(
      progress(time.get(), start, T.lockupFacetDuration),
      T.lockupOvershoot,
    );
    return {
      opacity: g > 0 ? 1 : 0,
      transform: [{ scale: Math.max(g, 0.001) }],
    };
  });

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        // Regrow around the eye, not the box centre. Physical coordinates: the mark is never mirrored.
        { transformOrigin: [MARK_EYE.x * scale, MARK_EYE.y * scale, 0] },
        style,
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}`}
      >
        <Path d={d} fill={color} />
      </Svg>
    </Animated.View>
  );
}

function Wordmark({
  width,
  color,
  wipeFromRight,
  centerTagline,
}: {
  width: number;
  color: string;
  wipeFromRight: boolean;
  /** Stacked lockup: the tagline sits centred under the name instead of flush left. */
  centerTagline: boolean;
}) {
  const { time } = useIntro();
  const height = (width * WORDMARK_VIEWBOX.height) / WORDMARK_VIEWBOX.width;

  const outer = useAnimatedStyle(() => {
    const e = easeOutQuint(
      progress(time.get(), T.wordmarkStart, T.wordmarkDuration),
    );
    return {
      opacity: e > 0 ? 1 : 0,
      transform: [{ translateY: (1 - e) * T.wordmarkRise }],
    };
  });
  // Wipe from the reading start: the left in LTR languages, the right in RTL ones.
  const clip = useAnimatedStyle(() => ({
    width:
      width *
      easeOutQuint(progress(time.get(), T.wordmarkStart, T.wordmarkDuration)),
  }));
  const anchor = wipeFromRight ? styles.anchorRight : styles.anchorLeft;

  return (
    <Animated.View style={[{ width, height }, outer]}>
      <Animated.View style={[styles.clip, anchor, clip]}>
        <Svg
          style={[styles.wordmarkSvg, anchor]}
          width={width}
          height={height}
          viewBox={`0 0 ${WORDMARK_VIEWBOX.width} ${WORDMARK_VIEWBOX.height}`}
        >
          <Path d={WORDMARK_NAME} fill={color} />
          <Path
            d={WORDMARK_TAGLINE}
            fill={color}
            x={centerTagline ? TAGLINE_CENTER_OFFSET : 0}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The lockup is fixed artwork: mark then wordmark, left to right, in every language.
  // Inside this LTR subtree, `left`/`right` are physical even when the app is RTL.
  row: { alignItems: "center", direction: "ltr" },
  stacked: { flexDirection: "column" },
  horizontal: { flexDirection: "row" },
  pupil: { position: "absolute", borderRadius: 999 },
  clip: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  wordmarkSvg: { position: "absolute", top: 0 },
  anchorLeft: { left: 0 },
  anchorRight: { right: 0 },
});
