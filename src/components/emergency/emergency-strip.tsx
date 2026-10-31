import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { STRIP_SIZE, type EmergencyEntry } from "@/lib/emergency";
import { callEmergency } from "@/lib/emergency-call";
import { entryTitle } from "@/lib/emergency-presentation";
import type { EmergencyScreen } from "@/lib/events/catalog";
import { flagOf } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

/**
 * The emergency numbers for where the phone is (src/lib/region/detect.ts):
 * the first four of the person's list, or the country's defaults. Each is
 * one tap from the dialer (design/Home.png, design/record-screen.png). Solid, so it stays readable over the camera.
 */
export function EmergencyStrip({ screen }: { screen: EmergencyScreen }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { country, strip, loading } = useEmergencyInfo();

  const call = async (entry: EmergencyEntry) => {
    const opened = await callEmergency(entry, country, screen);
    if (!opened) {
      Alert.alert(
        t("emergency.cannotCallTitle"),
        t("emergency.cannotCallBody", { number: entry.number }),
      );
    }
  };

  return (
    <View className="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
      <View className="flex-row items-center gap-2 bg-danger px-4 py-2.5 dark:bg-danger-dark">
        <SymbolView
          name={{ ios: "phone.fill", android: "call" }}
          size={15}
          tintColor={palette.onElectric}
        />
        <AppText
          weight="semibold"
          accessibilityRole="header"
          className="flex-1 text-[14px] text-on-electric dark:text-on-electric-dark"
          style={{ textAlign: "left" }}
        >
          {t("emergency.title")}
        </AppText>
        {/* Which country the numbers are for, so a wrong guess is visible. */}
        {country ? (
          <AppText
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="text-[15px]"
          >
            {flagOf(country)}
          </AppText>
        ) : null}
      </View>

      {loading ? (
        <EmergencyStripNumbersSkeleton />
      ) : (
        <View className="flex-row px-1.5 py-1.5">
          {strip.map((entry, i) => {
            const label = entryTitle(t, entry);
            const { number } = entry;
            return (
              <View key={entry.id} className="flex-1 flex-row">
                {i > 0 ? (
                  <View className="my-2 w-px bg-line dark:bg-line-dark" />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("emergency.callA11y", {
                    service: label,
                    number,
                  })}
                  onPress={() => call(entry)}
                  className="flex-1 items-center rounded-[12px] py-2 active:bg-select dark:active:bg-select-dark"
                >
                  <AppText
                    numberOfLines={1}
                    className="text-[12px] text-muted dark:text-muted-dark"
                  >
                    {label}
                  </AppText>
                  {/* Digits read left to right in every language. */}
                  <AppText
                    weight="extrabold"
                    script="latin"
                    numberOfLines={1}
                    // Personal numbers are long: shrink them to fit.
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                    className="mt-0.5 px-1 text-[20px] text-danger dark:text-danger-dark"
                  >
                    {number}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/**
 * The number buttons while a new country's numbers are fetched: same cells,
 * label and number as blocks.
 */
function EmergencyStripNumbersSkeleton() {
  return (
    <SkeletonScreen>
      <View className="flex-row px-1.5 py-1.5">
        {Array.from({ length: STRIP_SIZE }, (_, i) => (
          <View key={i} className="flex-1 flex-row">
            {i > 0 ? (
              <View className="my-2 w-px bg-line dark:bg-line-dark" />
            ) : null}
            <View className="flex-1 items-center gap-1.5 py-2">
              <Skeleton width="60%" height={12} radius={6} />
              <Skeleton width="45%" height={22} radius={8} />
            </View>
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}
