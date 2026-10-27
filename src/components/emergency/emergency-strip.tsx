import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import {
  EMERGENCY_NUMBERS,
  EMERGENCY_SERVICES,
  type EmergencyService,
} from "@/lib/emergency";
import { callEmergency } from "@/lib/emergency-call";
import type { EmergencyScreen } from "@/lib/events/catalog";
import { usePalette } from "@/theme/use-palette";

const LABEL_KEYS = {
  police: "emergency.police",
  gendarmerie: "emergency.gendarmerie",
  ambulance: "emergency.ambulance",
  fire: "emergency.fire",
} as const;

/**
 * The four emergency numbers, each one tap from the dialer (design/Home.png,
 * design/record-screen.png). Solid, so it stays readable over the camera.
 */
export function EmergencyStrip({ screen }: { screen: EmergencyScreen }) {
  const { t } = useTranslation();
  const { palette } = usePalette();

  const call = async (service: EmergencyService) => {
    const opened = await callEmergency(service, screen);
    if (!opened) {
      Alert.alert(
        t("emergency.cannotCallTitle"),
        t("emergency.cannotCallBody", { number: EMERGENCY_NUMBERS[service] }),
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
      </View>

      <View className="flex-row px-1.5 py-1.5">
        {EMERGENCY_SERVICES.map((service, i) => {
          const label = t(LABEL_KEYS[service]);
          const number = EMERGENCY_NUMBERS[service];
          return (
            <View key={service} className="flex-1 flex-row">
              {i > 0 ? (
                <View className="my-2 w-px bg-line dark:bg-line-dark" />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("emergency.callA11y", {
                  service: label,
                  number,
                })}
                onPress={() => call(service)}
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
                  className="mt-0.5 text-[20px] text-danger dark:text-danger-dark"
                >
                  {number}
                </AppText>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
