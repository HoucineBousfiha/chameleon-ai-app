// Every incident on this device, newest first, from the local database.
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";

import {
  IncidentRow,
  IncidentRowSkeleton,
} from "@/components/incidents/incident-row";
import { SkeletonScreen } from "@/components/ui/skeleton";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";
import { useIncidents } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";

export default function IncidentsScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { incidents } = useIncidents();

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      {/* Incidents is a tab, so "back" returns to the Home tab. */}
      <ScreenHeader
        title={t("incidents.title")}
        onBack={() => router.navigate("/")}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        {incidents === null ? (
          <SkeletonScreen>
            <View className="gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <IncidentRowSkeleton key={i} />
              ))}
            </View>
          </SkeletonScreen>
        ) : incidents.length > 0 ? (
          <View className="gap-2">
            {incidents.map((incident) => (
              <IncidentRow key={incident.id} incident={incident} />
            ))}
          </View>
        ) : (
          <View className="flex-1 items-center justify-center pb-16">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-select dark:bg-select-dark">
              <SymbolView
                name={{ ios: "tray", android: "inventory_2" }}
                size={28}
                tintColor={palette.electric}
              />
            </View>
            <AppText
              weight="bold"
              className="mt-4 text-center text-[19px] text-ink dark:text-ink-dark"
            >
              {t("incidents.emptyTitle")}
            </AppText>
            <AppText className="mt-2 max-w-[280px] text-center text-[15px] leading-[21px] text-muted dark:text-muted-dark">
              {t("incidents.emptyBody")}
            </AppText>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
