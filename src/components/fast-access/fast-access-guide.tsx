import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";

import { DeviceDemo, preloadDeviceDemo, type DemoPlace } from "@/components/fast-access/device-demo";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { haptic } from "@/lib/haptics";
import type { Worry } from "@/lib/onboarding/model";
import { usePalette } from "@/theme/use-palette";

// Where the camera can be opened from outside the app, and how to set each one
// up. Apps can't add these themselves, so a phone plays the gesture, and beside it
// are the steps. What's listed is
// what's built: targets/widgets on iOS, modules/fast-access on Android.

type Place = DemoPlace;

const iosVersion = Platform.OS === "ios" ? Number.parseInt(String(Platform.Version), 10) : 0;

// Controls need iOS 18. Android has no Lock Screen widgets, but Quick Settings tiles.
const PLACES: Place[] =
  Platform.OS === "ios"
    ? iosVersion >= 18
      ? ["lock", "home", "control", "icon"]
      : ["lock", "home", "icon"]
    : ["home", "tiles", "icon"];

const PLACE_ICONS: Record<Place, SymbolViewProps["name"]> = {
  home: { ios: "apps.iphone", android: "widgets" },
  lock: { ios: "lock.fill", android: "lock" },
  control: { ios: "switch.2", android: "tune" },
  tiles: { ios: "switch.2", android: "tune" },
  icon: { ios: "app.badge", android: "touch_app" },
};

const stepsKey = (place: Place) =>
  place === "home" && Platform.OS === "android" ? "homeAndroid" : place;

/** The shortcuts: pick a place, watch it done, then how to add it. */
export function FastAccessGuide({ scene = "accident" }: { scene?: Worry }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const { height: windowHeight } = useWindowDimensions();
  const [place, setPlace] = useState<Place>(PLACES[0]);
  const phoneH = Math.round(Math.min(360, Math.max(270, windowHeight * 0.4)));
  const number = new Intl.NumberFormat(locale);
  const steps = Object.values(
    t(`fastAccess.guide.steps.${stepsKey(place)}`, { returnObjects: true }) as Record<string, string>,
  );
  useEffect(() => preloadDeviceDemo(), []);

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={{ marginHorizontal: -24 }}
        contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}
      >
        {PLACES.map((option) => {
          const on = option === place;
          return (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                haptic.tick();
                setPlace(option);
              }}
              className={`h-9 flex-row items-center gap-1.5 rounded-full border px-3 active:opacity-80 ${
                on
                  ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark"
                  : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
              }`}
            >
              <SymbolView name={PLACE_ICONS[option]} size={14} tintColor={on ? palette.onElectric : palette.electric} />
              <AppText
                weight="semibold"
                className={`text-[13px] ${on ? "text-on-electric dark:text-on-electric-dark" : "text-ink dark:text-ink-dark"}`}
              >
                {t(`fastAccess.guide.places.${option}`)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="mt-4 flex-row items-start gap-4">
        <DeviceDemo key={place} place={place} scene={scene} height={phoneH} />
        <View className="flex-1">
          <View className="flex-row items-start gap-1.5" accessibilityLiveRegion="polite">
            <View className="mt-0.5">
              <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={15} tintColor={palette.success} />
            </View>
            <AppText weight="semibold" className="flex-1 text-[14px] leading-[19px] text-success dark:text-success-dark" style={{ textAlign: "left" }}>
              {t(place === "lock" ? "fastAccess.guide.lockOpened" : "fastAccess.guide.opened")}
            </AppText>
          </View>
          <AppText weight="bold" className="mt-3.5 text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t(place === "icon" ? "fastAccess.guide.useTitle" : "fastAccess.guide.addTitle")}
          </AppText>
          {steps.map((step, i) => (
            <View key={step} className="mt-2.5 flex-row gap-2">
              <View className="h-5 w-5 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                <AppText weight="bold" className="text-[11px] text-electric dark:text-electric-dark">
                  {number.format(i + 1)}
                </AppText>
              </View>
              <AppText className="flex-1 text-[13.5px] leading-[18px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {step}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
