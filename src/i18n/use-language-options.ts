import { availableLanguages, type AppLanguage } from "@/i18n/languages";
import { useEmergencyInfo } from "@/lib/region/detect";

/**
 * The languages the pickers list, for the country shown in Settings → Region
 * (the same one as the emergency numbers, so a country picked there counts).
 * Updates when the server confirms the country.
 */
export function useLanguageOptions(current?: AppLanguage): AppLanguage[] {
  const { country } = useEmergencyInfo();
  return availableLanguages(country, current);
}
