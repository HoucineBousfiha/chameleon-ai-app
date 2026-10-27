import type { NativeStackNavigationOptions } from "expo-router/native-stack";

import { useLanguage } from "@/i18n";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

/** Native header styling shared by the stacks inside the tabs (Incidents, Settings). */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { palette } = usePalette();
  const { script } = useLanguage();

  return {
    contentStyle: { backgroundColor: palette.canvas },
    headerStyle: { backgroundColor: palette.canvas },
    headerShadowVisible: false,
    headerTintColor: palette.electric,
    headerTitleStyle: {
      fontFamily: fontFamily(script, "bold"),
      color: palette.ink,
    },
    headerLargeTitleStyle: {
      fontFamily: fontFamily(script, "extrabold"),
      color: palette.ink,
    },
    headerBackButtonDisplayMode: "minimal",
  };
}
