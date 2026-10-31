// Every incident on this device, from the local database: searched and
// filtered on the device (src/lib/incidents/filter.ts), with where each one
// stands on the server when known.
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, TextInput, View } from "react-native";

import {
  IncidentRow,
  IncidentRowSkeleton,
} from "@/components/incidents/incident-row";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";
import { SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import {
  filterIncidents,
  incidentState,
  isFiltered,
  NO_FILTERS,
  PERIODS,
  STATE_FILTERS,
  type IncidentFilters,
} from "@/lib/incidents/filter";
import { INCIDENT_TYPES } from "@/lib/incidents/model";
import { INCIDENT_TYPE_LABEL_KEYS } from "@/lib/incidents/presentation";
import { useIncidents } from "@/lib/incidents/repository";
import { useIncidentStatuses, useWaitingIds } from "@/lib/incidents/statuses";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

export default function IncidentsScreen() {
  const { t } = useTranslation();
  const { script, rtl } = useLanguage();
  const { palette } = usePalette();
  const { incidents } = useIncidents();
  const server = useIncidentStatuses();
  const waiting = useWaitingIds();
  const [filters, setFilters] = useState<IncidentFilters>(NO_FILTERS);
  const [panelOpen, setPanelOpen] = useState(false);
  const set = (patch: Partial<IncidentFilters>) =>
    setFilters((f) => ({ ...f, ...patch }));

  const typeLabel = (type: (typeof INCIDENT_TYPES)[number]) =>
    t(INCIDENT_TYPE_LABEL_KEYS[type]);
  const shown = incidents
    ? filterIncidents(incidents, filters, {
        server,
        waiting,
        typeLabel,
        now: new Date(),
      })
    : null;
  // "Couldn't finish" only when there's something to show (or it's picked).
  const hasFailed =
    incidents?.some((i) => incidentState(i, server, waiting) === "failed") ??
    false;
  const states = STATE_FILTERS.filter(
    (s) => s !== "failed" || hasFailed || filters.state === "failed",
  );
  const panelActive =
    filters.type !== null ||
    filters.period !== "any" ||
    filters.order !== "newest";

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
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
          <>
            <View className="flex-row gap-2">
              <View className="h-11 flex-1 flex-row items-center gap-2 rounded-[12px] border border-line bg-sheet px-3 dark:border-line-dark dark:bg-sheet-dark">
                <SymbolView
                  name={{ ios: "magnifyingglass", android: "search" }}
                  size={16}
                  tintColor={palette.muted}
                />
                <TextInput
                  accessibilityLabel={t("incidents.search")}
                  value={filters.query}
                  onChangeText={(query) => set({ query })}
                  placeholder={t("incidents.search")}
                  placeholderTextColor={palette.muted}
                  autoCorrect={false}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                  className="h-11 flex-1 text-[16px] text-ink dark:text-ink-dark"
                  style={{
                    fontFamily: fontFamily(script, "regular"),
                    textAlign: rtl ? "right" : "left",
                  }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("incidents.filters")}
                accessibilityState={{
                  expanded: panelOpen,
                  selected: panelActive,
                }}
                onPress={() => setPanelOpen((open) => !open)}
                className={`h-11 w-11 items-center justify-center rounded-[12px] border ${
                  panelActive || panelOpen
                    ? "border-electric bg-select dark:border-electric-dark dark:bg-select-dark"
                    : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
                }`}
              >
                <SymbolView
                  name={{ ios: "line.3.horizontal.decrease", android: "tune" }}
                  size={18}
                  tintColor={
                    panelActive || panelOpen ? palette.electric : palette.ink
                  }
                />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              className="mt-3 grow-0"
              contentContainerStyle={{ gap: 8 }}
            >
              {states.map((state) => (
                <Chip
                  key={state}
                  label={t(`incidents.state.${state}`)}
                  selected={filters.state === state}
                  onPress={() => set({ state })}
                />
              ))}
            </ScrollView>

            {panelOpen ? (
              <View className="mt-3 gap-3 rounded-[16px] border border-line bg-sheet p-3.5 dark:border-line-dark dark:bg-sheet-dark">
                <PanelRow title={t("incidents.type")}>
                  <Chip
                    label={t("incidents.anyType")}
                    selected={filters.type === null}
                    onPress={() => set({ type: null })}
                  />
                  {INCIDENT_TYPES.map((type) => (
                    <Chip
                      key={type}
                      label={typeLabel(type)}
                      selected={filters.type === type}
                      onPress={() => set({ type })}
                    />
                  ))}
                </PanelRow>
                <PanelRow title={t("incidents.period.title")}>
                  {PERIODS.map((period) => (
                    <Chip
                      key={period}
                      label={t(`incidents.period.${period}`)}
                      selected={filters.period === period}
                      onPress={() => set({ period })}
                    />
                  ))}
                </PanelRow>
                <PanelRow title={t("incidents.order.title")}>
                  {(["newest", "oldest"] as const).map((order) => (
                    <Chip
                      key={order}
                      label={t(`incidents.order.${order}`)}
                      selected={filters.order === order}
                      onPress={() => set({ order })}
                    />
                  ))}
                </PanelRow>
              </View>
            ) : null}

            {shown && shown.length > 0 ? (
              <View className="mt-3 gap-2">
                {shown.map((incident) => (
                  <IncidentRow
                    key={incident.id}
                    incident={incident}
                    state={incidentState(incident, server, waiting)}
                  />
                ))}
              </View>
            ) : (
              <View className="items-center px-6 pt-12">
                <AppText
                  weight="bold"
                  className="text-center text-[17px] text-ink dark:text-ink-dark"
                >
                  {t("incidents.noMatchTitle")}
                </AppText>
                <AppText className="mt-1.5 text-center text-[15px] leading-[21px] text-muted dark:text-muted-dark">
                  {t("incidents.noMatchBody")}
                </AppText>
                {isFiltered(filters) || panelActive ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setFilters(NO_FILTERS)}
                    className="mt-4 h-11 items-center justify-center rounded-full bg-select px-5 active:opacity-70 dark:bg-select-dark"
                  >
                    <AppText
                      weight="semibold"
                      className="text-[15px] text-electric dark:text-electric-dark"
                    >
                      {t("incidents.clear")}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            )}
          </>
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

function PanelRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <AppText
        weight="semibold"
        className="text-[13px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {title}
      </AppText>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`rounded-full border px-3.5 py-2 ${
        selected
          ? "border-electric bg-select dark:border-electric-dark dark:bg-select-dark"
          : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
      }`}
    >
      <AppText
        weight={selected ? "semibold" : "regular"}
        className={`text-[14px] ${
          selected
            ? "text-electric dark:text-electric-dark"
            : "text-ink dark:text-ink-dark"
        }`}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
