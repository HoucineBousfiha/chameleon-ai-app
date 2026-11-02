import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import { usePalette } from "@/theme/use-palette";

const AnimatedPath = Animated.createAnimatedComponent(Path);

// The journey's progress is the logo itself: a thin bar leading to the
// Chameleon mark, whose six facets colour in as the person gets further. At the
// end the mark is whole. The mark always faces right, in RTL too (logo guideline).

const FACET_ORDER = [1, 2, 3, 4, 5, 0];
const MARK_SIZE = 34;

function Facet({ d, lit, color }: { d: string; lit: boolean; color: string }) {
  const on = useSharedValue(lit ? 1 : 0);
  useEffect(() => {
    on.set(withTiming(lit ? 1 : 0, { duration: 450 }));
  }, [lit, on]);
  const animatedProps = useAnimatedProps(() => ({ fillOpacity: on.get() }));
  return <AnimatedPath d={d} fill={color} animatedProps={animatedProps} />;
}

export function FacetProgress({ step, total }: { step: number; total: number }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const progress = total > 1 ? step / (total - 1) : 1;
  const lit = Math.ceil(progress * MARK_FACETS.length);

  const width = useSharedValue(progress);
  useEffect(() => {
    width.set(withSpring(progress, { damping: 18, stiffness: 120 }));
  }, [progress, width]);
  const bar = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("onboarding.step", { current: step + 1, total })}
      className="flex-1 flex-row items-center gap-2.5"
    >
      <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-control dark:bg-control-dark">
        <Animated.View className="h-full rounded-full bg-electric dark:bg-electric-dark" style={bar} />
      </View>
      <Svg width={MARK_SIZE} height={MARK_SIZE} viewBox={`0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}`}>
        {MARK_FACETS.map((d, i) => (
          <Path key={`base-${i}`} d={d} fill={palette.control} />
        ))}
        {MARK_FACETS.map((d, i) => (
          <Facet key={i} d={d} lit={FACET_ORDER.indexOf(i) < lit} color={palette.facets[i]} />
        ))}
        <Circle cx={MARK_EYE.x} cy={MARK_EYE.y} r={MARK_PUPIL_RADIUS} fill={palette.electric} />
      </Svg>
    </View>
  );
}
