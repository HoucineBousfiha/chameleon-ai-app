// "Where did it happen?": the country whose procedures apply to this
// incident, when it's unknown or the guess is wrong. It's the incident's
// country, never where the person is now. Choosing one rebuilds the plan
// for it (the report itself keeps its own region).
import { useAuth } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { requestPlan } from "@/lib/guidance/api";
import { normalizeText } from "@/lib/guidance/safety";
import { countryCodes, countryName, flagOf } from "@/lib/region/country-names";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

export default function JurisdictionSheet() {
  const { t } = useTranslation();
  const { id, current } = useLocalSearchParams<{ id: string; current?: string }>();
  const { language, script, rtl } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const all = useMemo(() => countryCodes(language), [language]);
  const q = normalizeText(query.trim());
  const shown = q
    ? all.filter(
        (c) =>
          normalizeText(countryName(c, language)).includes(q) ||
          normalizeText(countryName(c, "en")).includes(q) ||
          c.toLowerCase() === q,
      )
    : all;

  const choose = async (country: string) => {
    setBusy(country);
    const result = await requestPlan(() => getToken(), id, language, country);
    setBusy(null);
    if (result === "requested") {
      showToast(
        t("guidance.jurisdiction.updating", { country: countryName(country, language) }),
      );
      router.back();
    } else {
      showToast(t("guidance.status.failure.queue_unavailable"), "error");
    }
  };

  return (
    <View className="flex-1 bg-sheet dark:bg-sheet-dark" style={{ paddingTop: 20 }}>
      <View className="gap-1 px-5">
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="text-[22px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t("guidance.jurisdiction.pickerTitle")}
        </AppText>
        <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("guidance.jurisdiction.pickerNote")}
        </AppText>
        <TextInput
          accessibilityLabel={t("guidance.jurisdiction.search")}
          value={query}
          onChangeText={setQuery}
          placeholder={t("guidance.jurisdiction.search")}
          placeholderTextColor={palette.muted}
          autoCorrect={false}
          className="mt-3 h-11 rounded-[12px] border border-line bg-canvas px-3 text-[16px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
          style={{ fontFamily: fontFamily(script, "regular"), textAlign: rtl ? "right" : "left" }}
        />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(c) => c}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          <AppText className="mt-6 px-4 text-center text-[14px] text-muted dark:text-muted-dark">
            {t("guidance.jurisdiction.noMatch", { query })}
          </AppText>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: item === current, busy: busy === item }}
            disabled={busy !== null}
            onPress={() => void choose(item)}
            className="flex-row items-center gap-3 rounded-[12px] px-3 py-3 active:bg-select dark:active:bg-select-dark"
          >
            <Pulse active={busy === item} className="flex-1 flex-row items-center gap-3">
              <AppText className="text-[20px]">{flagOf(item)}</AppText>
              <AppText className="flex-1 text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {countryName(item, language)}
              </AppText>
            </Pulse>
            {item === current ? <CheckIcon size={14} color={palette.electric} /> : null}
          </Pressable>
        )}
      />
    </View>
  );
}
