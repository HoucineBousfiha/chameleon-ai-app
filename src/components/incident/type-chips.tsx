import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { INCIDENT_TYPES, type IncidentType } from "@/lib/incidents/model";
import { INCIDENT_TYPE_LABEL_KEYS } from "@/lib/incidents/presentation";

/** One choice among the incident types; tapping the selected one clears it. */
export function TypeChips({
  value,
  onChange,
}: {
  value: IncidentType | null;
  onChange: (value: IncidentType | null) => void;
}) {
  const { t } = useTranslation();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("details.type.title")}
      className="flex-row flex-wrap gap-2"
    >
      {INCIDENT_TYPES.map((type) => {
        const selected = type === value;
        return (
          <Pressable
            key={type}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(selected ? null : type)}
            className={`rounded-full border px-4 py-2.5 active:opacity-80 ${
              selected
                ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark"
                : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
            }`}
          >
            <AppText
              weight="semibold"
              className={`text-[14px] ${
                selected
                  ? "text-on-electric dark:text-on-electric-dark"
                  : "text-ink dark:text-ink-dark"
              }`}
            >
              {t(INCIDENT_TYPE_LABEL_KEYS[type])}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
