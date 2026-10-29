import { Platform } from "react-native";

/**
 * Space taken by the native tab bar above the bottom safe area (iOS floating
 * tab bar / Android Material navigation bar). For overlays drawn over the whole
 * window that must sit just above it (toasts).
 */
export const TAB_BAR_HEIGHT = Platform.select({ ios: 62, default: 80 });
