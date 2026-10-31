import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { primaryServiceEntry } from "@/lib/emergency";
import { callEmergency } from "@/lib/emergency-call";
import { EMERGENCY_LABEL_KEYS } from "@/lib/emergency-presentation";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

/**
 * "Emergency? Call 19" on every onboarding screen: someone who opens the
 * app for the first time in the middle of an incident can reach help
 * before finishing setup. The first service number for where the device is
 * (police in Morocco), from the same numbers as the emergency strip.
 */
export function EmergencyCallButton() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { country, entries } = useEmergencyInfo();
  const entry = primaryServiceEntry(entries);
  const service = t(EMERGENCY_LABEL_KEYS[entry.label]);

  const call = async () => {
    if (!(await callEmergency(entry, country, "onboarding"))) {
      Alert.alert(
        t("emergency.cannotCallTitle"),
        t("emergency.cannotCallBody", { number: entry.number }),
      );
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("onboarding.emergencyCall", {
        service,
        number: entry.number,
      })}
      hitSlop={8}
      onPress={() => void call()}
      className="h-11 min-w-11 flex-row items-center justify-center gap-1.5 rounded-full bg-danger px-3.5 active:opacity-80 dark:bg-danger-dark"
    >
      <SymbolView
        name={{ ios: "phone.fill", android: "call" }}
        size={15}
        tintColor={palette.onElectric}
      />
      <AppText
        weight="bold"
        className="text-[15px] text-on-electric dark:text-on-electric-dark"
      >
        {entry.number}
      </AppText>
    </Pressable>
  );
}
