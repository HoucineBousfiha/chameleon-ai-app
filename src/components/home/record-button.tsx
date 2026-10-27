import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { usePalette } from "@/theme/use-palette";

const SIZE = 196;
const HALO = 28;

/** The main action (design/Home.png): opens the camera to record evidence. */
export function RecordButton() {
  const { t } = useTranslation();
  const { palette } = usePalette();

  return (
    <View
      className="items-center justify-center self-center rounded-full bg-select dark:bg-select-dark"
      style={{ width: SIZE + HALO * 2, height: SIZE + HALO * 2 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("home.recordTitle")}
        accessibilityHint={t("home.recordHint")}
        onPress={() => router.push("/record")}
        className="items-center justify-center rounded-full bg-electric active:opacity-85 dark:bg-electric-dark"
        style={{
          width: SIZE,
          height: SIZE,
          boxShadow: "0 12px 28px rgba(2, 70, 241, 0.32)",
        }}
      >
        <SymbolView
          name={{ ios: "camera.fill", android: "photo_camera" }}
          size={44}
          tintColor={palette.onElectric}
        />
        <AppText
          weight="bold"
          numberOfLines={2}
          className="mt-2 px-5 text-center text-[20px] leading-[25px] text-on-electric dark:text-on-electric-dark"
        >
          {t("home.recordTitle")}
        </AppText>
        <AppText
          weight="medium"
          className="mt-1 text-[13px] text-on-electric dark:text-on-electric-dark"
          style={{ opacity: 0.85 }}
        >
          {t("home.recordModes")}
        </AppText>
      </Pressable>
    </View>
  );
}
