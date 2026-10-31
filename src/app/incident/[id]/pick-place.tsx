import { AppleMaps } from "expo-maps";
import { SymbolView } from "expo-symbols";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { settleMapPick, type MapPoint } from "@/lib/guidance/map-pick";
import { usePalette } from "@/theme/use-palette";

const ZOOM = 14;
/** Morocco, when there's nothing better to start from. */
const FALLBACK = { latitude: 31.8, longitude: -7.1, zoom: 5 };

/**
 * Nearby help → Somewhere else → Choose on a map (iOS 17+, Apple Maps). The
 * person moves the map under a fixed pin and searches there. Only the point
 * leaves this screen; it's rounded on the server and not kept.
 */
export default function PickPlaceScreen() {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const insets = useSafeAreaInsets();
  const { lat, lng } = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const start =
    lat && lng && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
      ? { latitude: Number(lat), longitude: Number(lng), zoom: ZOOM }
      : FALLBACK;
  const [center, setCenter] = useState<MapPoint | null>(null);
  const answered = useRef(false);

  // Closed without choosing: no point.
  useEffect(
    () => () => {
      if (!answered.current) settleMapPick(null);
    },
    [],
  );

  const close = (point: MapPoint | null) => {
    answered.current = true;
    settleMapPick(point);
    router.back();
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <AppleMaps.View
        style={{ flex: 1 }}
        cameraPosition={{
          coordinates: { latitude: start.latitude, longitude: start.longitude },
          zoom: start.zoom,
        }}
        onCameraMove={({ coordinates }) => {
          if (coordinates.latitude != null && coordinates.longitude != null) {
            setCenter({ latitude: coordinates.latitude, longitude: coordinates.longitude });
          }
        }}
        uiSettings={{ compassEnabled: true, scaleBarEnabled: true, togglePitchEnabled: false }}
        colorScheme={scheme === "dark" ? AppleMaps.MapColorScheme.DARK : AppleMaps.MapColorScheme.LIGHT}
      />

      {/* The pin stays in the middle; its tip marks the point. */}
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <View style={{ marginBottom: 34 }}>
          <SymbolView name={{ ios: "mappin", android: "place" }} size={40} tintColor={palette.electric} />
        </View>
      </View>

      <View className="absolute inset-x-4" style={{ top: insets.top + 8 }}>
        <View className="flex-row items-center gap-3 rounded-[16px] bg-sheet px-3 py-2.5 dark:bg-sheet-dark">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.cancel")}
            hitSlop={8}
            onPress={() => close(null)}
            className="h-9 w-9 items-center justify-center rounded-full bg-control active:opacity-70 dark:bg-control-dark"
          >
            <SymbolView name={{ ios: "xmark", android: "close" }} size={14} tintColor={palette.ink} />
          </Pressable>
          <AppText className="flex-1 text-[14px] leading-[19px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("guidance.places.mapHint")}
          </AppText>
        </View>
      </View>

      <View className="absolute inset-x-4" style={{ bottom: insets.bottom + 16 }}>
        <PrimaryButton
          label={t("guidance.places.searchHere")}
          disabled={!center}
          onPress={() => center && close(center)}
        />
      </View>
    </View>
  );
}
