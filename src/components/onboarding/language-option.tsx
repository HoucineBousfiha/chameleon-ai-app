import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import { appAssetUrl } from "@/lib/imagekit";
import { usePalette } from "@/theme/use-palette";

const FLAG_SIZE = 40;
const RADIO_SIZE = 24;

type LanguageOptionProps = {
  language: AppLanguage;
  selected: boolean;
  onSelect: (language: AppLanguage) => void;
};

export function LanguageOption({
  language,
  selected,
  onSelect,
}: LanguageOptionProps) {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const info = LANGUAGES[language];

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={info.endonym}
      accessibilityHint={t("onboarding.language.optionHint")}
      accessibilityLanguage={info.locale}
      onPress={() => onSelect(language)}
      className={`h-[60px] flex-row items-center overflow-hidden rounded-2xl border px-5 active:opacity-90 ${
        selected
          ? "border-electric dark:border-electric-dark"
          : "border-line dark:border-line-dark"
      } bg-surface dark:bg-surface-dark`}
      style={{
        borderWidth: selected ? 1.5 : 1,
        boxShadow:
          scheme === "light" && !selected
            ? "0 2px 10px rgba(11, 26, 58, 0.05)"
            : undefined,
      }}
    >
      {selected ? (
        <View className="absolute inset-0 bg-select dark:bg-select-dark" />
      ) : null}

      <Image
        source={appAssetUrl(info.flag, {
          width: FLAG_SIZE,
          height: FLAG_SIZE,
          format: "png",
        })}
        style={{
          width: FLAG_SIZE,
          height: FLAG_SIZE,
          borderRadius: FLAG_SIZE / 2,
          backgroundColor: palette.line,
        }}
        contentFit="cover"
        transition={150}
        accessible={false}
      />

      {/* The endonym is in its own script, whatever the UI language. */}
      <AppText
        weight="medium"
        script={info.script}
        className={`ms-5 flex-1 text-[17px] ${
          selected
            ? "text-electric dark:text-electric-dark"
            : "text-ink dark:text-ink-dark"
        }`}
        style={{
          textAlign: "left",
          writingDirection: info.rtl ? "rtl" : "ltr",
        }}
        numberOfLines={1}
      >
        {info.endonym}
      </AppText>

      <View
        className={`items-center justify-center rounded-full ${
          selected ? "bg-electric dark:bg-electric-dark" : ""
        }`}
        style={{
          width: RADIO_SIZE,
          height: RADIO_SIZE,
          borderWidth: selected ? 0 : 2,
          borderColor: selected ? undefined : palette.control,
        }}
      >
        {selected ? <CheckIcon size={14} color={palette.onElectric} /> : null}
      </View>
    </Pressable>
  );
}
