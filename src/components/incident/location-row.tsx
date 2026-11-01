import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Platform, Pressable, View } from "react-native";

import { CAN_SHOW_MAP, LocationMap } from "@/components/incident/location-map";
import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import type { IncidentLocation } from "@/lib/incidents/repository";
import { getLocatePermission, locateHere } from "@/lib/location";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

// Recorded in the last half hour: the person is most likely still there.
const AUTO_LOCATE_WINDOW_MS = 30 * 60_000;

/**
 * Where it happened (design: "Location (automatic)"). Filled automatically
 * just after a capture in the app's camera, once location is allowed;
 * otherwise one tap away. Files from the gallery never count: they weren't
 * taken here, now, so the device's position says nothing about them.
 * Refusing location never blocks anything. Once set, iOS 17+ shows it on a
 * small Apple Maps preview above the address; Android shows the row alone.
 */
export function LocationRow({
  location,
  cameraCapturedAt,
  onChange,
}: {
  location: IncidentLocation | null;
  /** The latest photo or video taken with the app's camera, if any. */
  cameraCapturedAt: string | null;
  onChange: (location: IncidentLocation | null) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const [locating, setLocating] = useState(false);
  const autoTried = useRef(false);

  const locate = useCallback(
    async (ask: boolean) => {
      setLocating(true);
      try {
        const result = await locateHere({ ask });
        if (result.ok) {
          await onChange(result.location);
        } else if (ask && result.reason === "blocked") {
          Alert.alert(
            t("details.location.permissionTitle"),
            t("details.location.permissionBody"),
            [
              { text: t("common.cancel"), style: "cancel" },
              {
                text: t("common.openSettings"),
                onPress: () => Linking.openSettings(),
              },
            ],
          );
        } else if (ask && result.reason === "unavailable") {
          showToast(t("details.location.unavailable"), "error");
        }
      } finally {
        setLocating(false);
      }
    },
    [onChange, t],
  );

  // Automatic, silent fill: once per visit, only just after a camera
  // capture, only if location is already allowed.
  useEffect(() => {
    if (location || autoTried.current) return;
    autoTried.current = true;
    const fresh =
      cameraCapturedAt !== null &&
      Date.now() - Date.parse(cameraCapturedAt) < AUTO_LOCATE_WINDOW_MS;
    if (!fresh) return;
    void getLocatePermission().then((status) => {
      if (status === "granted") void locate(false);
    });
  }, [location, cameraCapturedAt, locate]);

  const onPress = () => {
    if (locating) return;
    if (!location) {
      void locate(true);
      return;
    }
    const { latitude, longitude } = location;
    Alert.alert(t("details.location.optionsTitle"), undefined, [
      ...(Platform.OS === "ios"
        ? [
            {
              text: t("details.location.openMaps"),
              onPress: () =>
                void Linking.openURL(
                  `maps://?ll=${latitude},${longitude}&q=${latitude},${longitude}`,
                ),
            },
          ]
        : []),
      { text: t("details.location.update"), onPress: () => void locate(true) },
      {
        text: t("details.location.remove"),
        style: "destructive",
        onPress: () => void onChange(null),
      },
      { text: t("common.cancel"), style: "cancel" },
    ]);
  };

  const primary = locating
    ? t("details.location.locating")
    : location
      ? (location.address ??
        location.city ??
        `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`)
      : t("details.location.add");
  const secondary = location?.address && location.city ? location.city : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("details.location.title")}, ${primary}`}
      onPress={onPress}
      className="overflow-hidden rounded-[16px] border border-line bg-sheet active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
    >
      {location && CAN_SHOW_MAP ? <LocationMap location={location} /> : null}
      <View className="flex-row items-center gap-3 p-3.5">
        <SymbolView
          name={{ ios: "mappin.and.ellipse", android: "location_on" }}
          size={20}
          tintColor={palette.electric}
        />
        <View className="flex-1">
          <AppText
            className="text-[13px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {`${t("details.location.title")} ${t("details.location.automatic")}`}
          </AppText>
          {locating ? (
            <View className="mt-1.5">
              <Skeleton width="70%" height={14} radius={7} />
            </View>
          ) : (
            <AppText
              weight="semibold"
              numberOfLines={2}
              className={`mt-0.5 text-[15px] ${
                location
                  ? "text-ink dark:text-ink-dark"
                  : "text-electric dark:text-electric-dark"
              }`}
              style={{ textAlign: "left" }}
            >
              {secondary ? `${primary}, ${secondary}` : primary}
            </AppText>
          )}
        </View>
        <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
      </View>
    </Pressable>
  );
}
