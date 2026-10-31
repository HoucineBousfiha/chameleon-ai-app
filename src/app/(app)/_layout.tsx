import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { DynamicColorIOS, Platform } from "react-native";

import { useIntro } from "@/components/splash/intro";
import { dark, light } from "@/theme/brand-palette";
import { useFastAccessRouting } from "@/lib/fast-access/launch";
import { askForDisclaimer } from "@/lib/launch/disclaimer-gate";
import { needsDisclaimerUpdate } from "@/lib/launch/launch-flow";
import { usePalette } from "@/theme/use-palette";

// The system tab bar (Liquid Glass on iOS 26+, Material on Android):
// Home · Incidents · Settings. In RTL the order mirrors with the layout.
export default function AppTabsLayout() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  // App icon quick actions and iOS controls: open what was picked.
  useFastAccessRouting();
  // Hidden while the splash plays (its first frame must match the native
  // splash); it slides in when the pupil hands off to Home's logo.
  const { interactive } = useIntro();

  // The disclaimer changed since it was accepted: show only it, once the
  // intro has handed over to Home.
  useEffect(() => {
    if (interactive && needsDisclaimerUpdate()) void askForDisclaimer("update");
  }, [interactive]);

  // iOS recolours the glass bar itself, so give it a colour that follows the
  // light/dark trait (which also follows the in-app Appearance setting).
  const tint =
    Platform.OS === "ios"
      ? DynamicColorIOS({ light: light.electric, dark: dark.electric })
      : palette.electric;

  return (
    <NativeTabs
      hidden={!interactive}
      tintColor={tint}
      backgroundColor={Platform.OS === "android" ? palette.sheet : undefined}
      indicatorColor={palette.select}
      iconColor={Platform.OS === "android" ? palette.muted : undefined}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md={{ default: "home", selected: "home_filled" }}
        />
        <NativeTabs.Trigger.Label>{t("tabs.home")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="incidents">
        <NativeTabs.Trigger.Icon
          sf={{
            default: "list.bullet.rectangle",
            selected: "list.bullet.rectangle.fill",
          }}
          md="list_alt"
        />
        <NativeTabs.Trigger.Label>
          {t("tabs.incidents")}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon
          sf={{ default: "gearshape", selected: "gearshape.fill" }}
          md="settings"
        />
        <NativeTabs.Trigger.Label>
          {t("tabs.settings")}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
