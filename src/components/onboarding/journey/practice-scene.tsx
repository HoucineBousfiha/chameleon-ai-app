import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect as SvgRect, Stop } from "react-native-svg";

import { WORRY_DETAIL_ICONS, WORRY_ICONS } from "@/components/onboarding/journey/presentation";
import { appAssetUrl } from "@/lib/imagekit";
import type { Worry } from "@/lib/onboarding/model";
import { usePalette } from "@/theme/use-palette";

const SCENE_WIDTH_PT = 440;

const sceneUrl = (scene: Worry) =>
  appAssetUrl(`/app-assets/onboarding/scenes/${scene}.png`, { width: SCENE_WIDTH_PT, format: "webp" });

/** Downloaded ahead of the practice, so the camera opens on its picture. */
export function preloadScene(scene: Worry) {
  void Image.prefetch(sceneUrl(scene));
}

/**
 * The picture in a practice camera, standing in for the live preview. Drawn
 * underneath, for a first launch with no network yet.
 */
export function PracticeScene({ scene, size }: { scene: Worry; size?: number }) {
  const { palette } = usePalette();
  const { width, height } = useWindowDimensions();
  const icon = size ?? width * 0.24;
  return (
    <View
      style={StyleSheet.absoluteFill}
      className="items-center justify-center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.electric} stopOpacity={0.75} />
            <Stop offset="0.55" stopColor={palette.camera} stopOpacity={0.2} />
            <Stop offset="1" stopColor={palette.camera} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <SvgRect x="0" y="0" width="100%" height="100%" fill={palette.camera} />
        <SvgRect x="0" y="0" width="100%" height="100%" fill="url(#sky)" />
      </Svg>
      <View className="flex-row items-end gap-1" style={size ? undefined : { marginTop: height * 0.08 }}>
        <SymbolView name={WORRY_ICONS[scene]} size={icon} tintColor={palette.onElectric} />
        <SymbolView name={WORRY_DETAIL_ICONS[scene]} size={icon * 0.46} tintColor={palette.facets[2]} />
      </View>
      <Image source={sceneUrl(scene)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
    </View>
  );
}
