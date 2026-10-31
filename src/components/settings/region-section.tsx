import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { useLanguage } from "@/i18n";
import { countryName, flagOf } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import type { RegionSource } from "@/lib/region/resolve";

const BASED_ON_KEYS = {
  manual: "region.basedOn.manual",
  gps: "region.basedOn.gps",
  timeZone: "region.basedOn.timeZone",
  ip: "region.basedOn.ip",
  locale: "region.basedOn.locale",
} as const satisfies Record<RegionSource, string>;

/**
 * The country the emergency numbers are for, and what it was based on. It
 * updates by itself when the device moves to another country. In Settings
 * (`editable`) it opens the country picker, for when detection is wrong;
 * read-only in Profile.
 */
export function RegionSection({ editable = false }: { editable?: boolean }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { country, source } = useEmergencyInfo();

  const value = country
    ? `${flagOf(country)} ${countryName(country, language)}`
    : t("region.unknown");
  const footer =
    country && source
      ? `${t(BASED_ON_KEYS[source])} ${t("region.usage")}`
      : t("region.unknownHint");

  return (
    <SettingsSection title={t("region.title")} footer={footer}>
      <SettingsRow
        icon={{ ios: "location.circle", android: "location_on" }}
        label={t("region.country")}
        value={value}
        onPress={editable ? () => router.push("/settings/country") : undefined}
      />
    </SettingsSection>
  );
}
