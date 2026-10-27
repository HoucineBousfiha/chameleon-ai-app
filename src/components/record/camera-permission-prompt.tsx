import type { PermissionResponse } from "expo-camera";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { usePalette } from "@/theme/use-palette";

/**
 * Shown before the system camera prompt, so people know why we ask. Once
 * the system won't ask again (denied for good), it points to Settings.
 */
export function CameraPermissionPrompt({
  permission,
  onAllow,
  onClose,
}: {
  permission: PermissionResponse;
  onAllow: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const blocked = !permission.canAskAgain;

  return (
    <View
      className="flex-1 bg-canvas px-[30px] dark:bg-canvas-dark"
      style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("record.close")}
        hitSlop={8}
        onPress={onClose}
        className="-ms-2 h-11 w-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
      >
        <SymbolView
          name={{ ios: "xmark", android: "close" }}
          size={20}
          tintColor={palette.ink}
        />
      </Pressable>

      <View className="flex-1 justify-center">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-select dark:bg-select-dark">
          <SymbolView
            name={{ ios: "camera.fill", android: "photo_camera" }}
            size={28}
            tintColor={palette.electric}
          />
        </View>
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="mt-5 text-[28px] leading-[34px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left", letterSpacing: -0.4 }}
        >
          {t(
            blocked ? "record.permissionDeniedTitle" : "record.permissionTitle",
          )}
        </AppText>
        <AppText
          className="mt-3 text-[17px] leading-[25px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t(blocked ? "record.permissionDeniedBody" : "record.permissionBody")}
        </AppText>
      </View>

      <PrimaryButton
        label={t(blocked ? "record.openSettings" : "record.permissionAllow")}
        forward={!blocked}
        onPress={blocked ? () => Linking.openSettings() : onAllow}
      />
    </View>
  );
}
