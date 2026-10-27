import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { useStackScreenOptions } from "@/components/navigation/use-stack-screen-options";

// The Incidents tab's own stack: the list now, incident details later (Phase 9).
export default function IncidentsLayout() {
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen
        name="index"
        options={{ title: t("incidents.title"), headerLargeTitle: true }}
      />
    </Stack>
  );
}
