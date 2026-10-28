import { AppleMaps } from "expo-maps";
import { Platform, View } from "react-native";

import type { IncidentLocation } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";

const HEIGHT = 128;
const ZOOM = 15;

/** Apple Maps in SwiftUI (expo-maps) needs iOS 17. */
export const CAN_SHOW_MAP =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 17;

/**
 * A small, still Apple Maps preview of where it happened (iOS 17+), on top of
 * the location row. Not interactive: a tap goes to the row (options, open in
 * Maps), and it never fights the screen's scroll. Points of interest are
 * hidden so only the pin stands out. Android keeps the row alone.
 */
export function LocationMap({ location }: { location: IncidentLocation }) {
  const { palette, scheme } = usePalette();
  const coordinates = {
    latitude: location.latitude,
    longitude: location.longitude,
  };

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: HEIGHT }}
    >
      <AppleMaps.View
        // The camera is set once: a new place remounts the map on it.
        key={`${location.latitude},${location.longitude}`}
        style={{ flex: 1 }}
        cameraPosition={{ coordinates, zoom: ZOOM }}
        markers={[
          {
            id: "incident",
            coordinates,
            tintColor: palette.electric,
          },
        ]}
        properties={{ pointsOfInterest: { including: [] } }}
        uiSettings={{
          compassEnabled: false,
          myLocationButtonEnabled: false,
          scaleBarEnabled: false,
          togglePitchEnabled: false,
        }}
        colorScheme={
          scheme === "dark"
            ? AppleMaps.MapColorScheme.DARK
            : AppleMaps.MapColorScheme.LIGHT
        }
      />
    </View>
  );
}
