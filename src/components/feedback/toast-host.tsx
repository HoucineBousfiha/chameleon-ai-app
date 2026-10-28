import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";

import { AppText } from "@/components/ui/app-text";
import { hideToast, useCurrentToast, type ToastTone } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

// Space taken by the native tab bar above the bottom safe area, so the toast
// sits just above it (iOS floating tab bar / Android Material navigation bar).
const TAB_BAR_HEIGHT = Platform.select({ ios: 62, default: 80 });

const ICONS: Record<ToastTone, SymbolViewProps["name"]> = {
  success: { ios: "checkmark.circle.fill", android: "check_circle" },
  info: { ios: "info.circle.fill", android: "info" },
  error: { ios: "exclamationmark.circle.fill", android: "error" },
};

/**
 * Renders the current toast just above the native tab bar: a small pill with
 * an icon and one line. Tap to dismiss. On iOS it sits in a full-window overlay,
 * so it stays visible above sheets and modals.
 */
export function ToastHost() {
  const toast = useCurrentToast();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { palette } = usePalette();

  const content = (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0 items-center px-4"
      style={{ bottom: insets.bottom + TAB_BAR_HEIGHT + 8 }}
    >
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={FadeInDown.duration(220)}
          exiting={FadeOutDown.duration(180)}
        >
          <Pressable
            accessibilityRole="alert"
            accessibilityHint={t("toast.dismiss")}
            onPress={() => hideToast(toast.id)}
            className={`max-w-[440px] flex-row items-center gap-2.5 rounded-full px-4 py-3 ${
              toast.tone === "error"
                ? "bg-danger dark:bg-danger-dark"
                : "bg-ink dark:bg-ink-dark"
            }`}
            style={{ boxShadow: "0 6px 20px rgba(0, 0, 0, 0.18)" }}
          >
            <SymbolView
              name={ICONS[toast.tone]}
              size={18}
              tintColor={
                toast.tone === "error" ? palette.onElectric : palette.canvas
              }
            />
            <AppText
              weight="semibold"
              numberOfLines={2}
              className={`shrink text-[15px] ${
                toast.tone === "error"
                  ? "text-on-electric dark:text-on-electric-dark"
                  : "text-canvas dark:text-canvas-dark"
              }`}
            >
              {toast.message}
            </AppText>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );

  return Platform.OS === "ios" ? (
    <FullWindowOverlay>{content}</FullWindowOverlay>
  ) : (
    content
  );
}
