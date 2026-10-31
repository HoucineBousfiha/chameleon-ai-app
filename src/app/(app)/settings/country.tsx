import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { normalizeText } from "@/lib/guidance/safety";
import { countryCodes, countryName, flagOf } from "@/lib/region/country-names";
import {
  detectedCountry,
  manualCountry,
  setManualCountry,
} from "@/lib/region/detect";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

const AUTOMATIC = "automatic";

/**
 * Settings → Region → Country: the country the emergency numbers are for,
 * picked by hand when detection is wrong, or back to "Automatic". The
 * choice stays on this device and is sent with the region hints, so a new
 * incident gets it too. The new numbers show as soon as this closes.
 */
export default function CountryScreen() {
  const { t } = useTranslation();
  const { language, script, rtl } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [chosen] = useState(manualCountry);
  const [detected] = useState(detectedCountry);

  const all = useMemo(() => countryCodes(language), [language]);
  const q = normalizeText(query.trim());
  const countries = q
    ? all.filter(
        (c) =>
          normalizeText(countryName(c, language)).includes(q) ||
          normalizeText(countryName(c, "en")).includes(q) ||
          c.toLowerCase() === q,
      )
    : all;
  // "Automatic" first, unless the person is searching.
  const rows = q ? countries : [AUTOMATIC, ...countries];

  const choose = (country: string | null) => {
    setManualCountry(country);
    router.back();
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("region.pickTitle")} onBack={() => router.back()} />
      <View className="gap-3 px-5 pb-2">
        <AppText
          className="text-[14px] leading-[20px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("region.pickNote")}
        </AppText>
        <TextInput
          accessibilityLabel={t("region.search")}
          value={query}
          onChangeText={setQuery}
          placeholder={t("region.search")}
          placeholderTextColor={palette.muted}
          autoCorrect={false}
          className="h-11 rounded-[12px] border border-line bg-sheet px-3 text-[16px] text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
          style={{ fontFamily: fontFamily(script, "regular"), textAlign: rtl ? "right" : "left" }}
        />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(c) => c}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          <AppText className="mt-6 px-4 text-center text-[14px] text-muted dark:text-muted-dark">
            {t("region.noMatch", { query })}
          </AppText>
        }
        renderItem={({ item }) => {
          const automatic = item === AUTOMATIC;
          const selected = automatic ? chosen === null : item === chosen;
          const label = automatic
            ? detected
              ? t("region.automaticDetected", {
                  country: `${flagOf(detected)} ${countryName(detected, language)}`,
                })
              : t("region.automatic")
            : countryName(item, language);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => choose(automatic ? null : item)}
              className="flex-row items-center gap-3 rounded-[12px] px-3 py-3 active:bg-select dark:active:bg-select-dark"
            >
              {automatic ? null : <AppText className="text-[20px]">{flagOf(item)}</AppText>}
              <AppText
                weight={automatic ? "semibold" : "regular"}
                className="flex-1 text-[16px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {label}
              </AppText>
              {selected ? <CheckIcon size={14} color={palette.electric} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
