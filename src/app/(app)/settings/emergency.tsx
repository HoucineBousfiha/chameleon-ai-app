import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";

import { ReportLink } from "@/components/feedback/report-link";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { SortableList } from "@/components/ui/sortable-list";
import { useLanguage } from "@/i18n";
import { MAX_ENTRIES, STRIP_SIZE, type EmergencyEntry } from "@/lib/emergency";
import { reorderEntries, restoreDefaults } from "@/lib/emergency-custom";
import { entryIcon, entryTitle } from "@/lib/emergency-presentation";
import { countryName, flagOf } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

const ROW_HEIGHT = 68;
const ROW_GAP = 8;

// The person's emergency numbers for the country they're in. The first
// four are the strip on Home and Record; drag ≡ to change which. Tap a
// number to edit or delete it. Changes stay on this phone.
export default function EmergencyNumbersScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { palette } = usePalette();
  const { country, entries, customized, loading } = useEmergencyInfo();

  const place = country
    ? `${flagOf(country)} ${countryName(country, language)}`
    : null;

  const add = () => {
    if (entries.length >= MAX_ENTRIES) {
      showToast(t("emergencyNumbers.limit", { count: MAX_ENTRIES }), "info");
      return;
    }
    router.push("/emergency-number");
  };

  const edit = (entry: EmergencyEntry) =>
    router.push({
      pathname: "/emergency-number",
      params: { id: entry.id },
    });

  /** Screen readers: move one place up (-1) or down (+1). */
  const move = (entry: EmergencyEntry, by: -1 | 1) => {
    const ids = entries.map((e) => e.id);
    const from = ids.indexOf(entry.id);
    const to = from + by;
    if (to < 0 || to >= ids.length) return;
    ids.splice(from, 1);
    ids.splice(to, 0, entry.id);
    reorderEntries(country, entries, ids);
  };

  const confirmRestore = () => {
    Alert.alert(
      t("emergencyNumbers.restoreTitle"),
      t("emergencyNumbers.restoreBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("emergencyNumbers.restoreConfirm"),
          style: "destructive",
          onPress: () => {
            restoreDefaults(country);
            showToast(t("emergencyNumbers.toast.restored"));
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={t("emergencyNumbers.title")}
        onBack={() => router.back()}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        <AppText
          className="mb-4 px-1 text-[14px] leading-[20px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {place
            ? t("emergencyNumbers.intro", { country: place, count: STRIP_SIZE })
            : t("emergencyNumbers.introUnknown", { count: STRIP_SIZE })}
        </AppText>

        {loading ? (
          <EmergencyNumbersSkeleton />
        ) : (
          <>
            <SortableList
              items={entries}
              rowHeight={ROW_HEIGHT}
              gap={ROW_GAP}
              rowClassName="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
              onReorder={(ids) => reorderEntries(country, entries, ids)}
              renderHandle={() => (
                <View
                  className="h-full justify-center pe-4 ps-2"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <SymbolView
                    name={{
                      ios: "line.3.horizontal",
                      android: "drag_indicator",
                    }}
                    size={20}
                    tintColor={palette.muted}
                  />
                </View>
              )}
              renderRow={(entry, index) => (
                <EntryRow
                  entry={entry}
                  onBar={index < STRIP_SIZE}
                  first={index === 0}
                  last={index === entries.length - 1}
                  onPress={() => edit(entry)}
                  onMove={(by) => move(entry, by)}
                />
              )}
            />

            <Pressable
              accessibilityRole="button"
              onPress={add}
              className="mb-7 mt-3 h-[54px] flex-row items-center justify-center gap-2 rounded-[18px] border border-dashed border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
            >
              <SymbolView
                name={{ ios: "plus.circle.fill", android: "add_circle" }}
                size={20}
                tintColor={palette.electric}
              />
              <AppText
                weight="semibold"
                className="text-[16px] text-electric dark:text-electric-dark"
              >
                {t("emergencyNumbers.add")}
              </AppText>
            </Pressable>
          </>
        )}

        {/* A default number that's wrong for this country. */}
        <ReportLink
          target="emergency_numbers"
          refs={{ country: country ?? undefined }}
        />

        {customized ? (
          <SettingsSection footer={t("emergencyNumbers.restoreFooter")}>
            <SettingsRow
              icon={{ ios: "arrow.counterclockwise", android: "restart_alt" }}
              label={t("emergencyNumbers.restore")}
              destructive
              onPress={confirmRestore}
            />
          </SettingsSection>
        ) : null}
      </ScrollView>
    </View>
  );
}

/**
 * The list while a new country's numbers are fetched: rows the size of
 * EntryRow (icon, title, number), then the Add button's place.
 */
function EmergencyNumbersSkeleton() {
  return (
    <SkeletonScreen>
      <View style={{ gap: ROW_GAP }}>
        {Array.from({ length: STRIP_SIZE }, (_, i) => (
          <View
            key={i}
            style={{ height: ROW_HEIGHT }}
            className="flex-row items-center rounded-[18px] border border-line bg-sheet ps-4 dark:border-line-dark dark:bg-sheet-dark"
          >
            <Skeleton width={36} height={36} radius={10} />
            <View className="ms-3 flex-1 gap-2 pe-4">
              <Skeleton width="45%" height={14} radius={7} />
              <Skeleton width={56} height={13} radius={6} />
            </View>
          </View>
        ))}
      </View>
      <View className="mb-7 mt-3">
        <Skeleton height={54} radius={18} />
      </View>
    </SkeletonScreen>
  );
}

function EntryRow({
  entry,
  onBar,
  first,
  last,
  onPress,
  onMove,
}: {
  entry: EmergencyEntry;
  /** Among the first four: shown on the strip. */
  onBar: boolean;
  first: boolean;
  last: boolean;
  onPress: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const title = entryTitle(t, entry);

  const actions = [
    ...(first ? [] : [{ name: "moveUp", label: t("emergencyNumbers.moveUp") }]),
    ...(last
      ? []
      : [{ name: "moveDown", label: t("emergencyNumbers.moveDown") }]),
  ];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${entry.number}${
        onBar ? `, ${t("emergencyNumbers.onBar")}` : ""
      }`}
      accessibilityHint={t("emergencyNumbers.editHint")}
      accessibilityActions={actions}
      onAccessibilityAction={(event) =>
        onMove(event.nativeEvent.actionName === "moveUp" ? -1 : 1)
      }
      onPress={onPress}
      className="h-full flex-row items-center ps-4 active:bg-select dark:active:bg-select-dark"
    >
      <View
        className={`h-9 w-9 items-center justify-center rounded-[10px] ${
          onBar
            ? "bg-danger dark:bg-danger-dark"
            : "bg-select dark:bg-select-dark"
        }`}
      >
        <SymbolView
          name={entryIcon(entry)}
          size={18}
          tintColor={onBar ? palette.onElectric : palette.muted}
        />
      </View>
      <View className="ms-3 flex-1">
        <AppText
          weight="semibold"
          numberOfLines={1}
          className="text-[16px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
        <View className="mt-0.5 flex-row items-center gap-2">
          {/* Digits read left to right in every language. */}
          <AppText
            weight="semibold"
            script="latin"
            numberOfLines={1}
            className="text-[15px] text-danger dark:text-danger-dark"
            style={{ writingDirection: "ltr" }}
          >
            {entry.number}
          </AppText>
          {onBar ? (
            <AppText className="text-[12px] text-muted dark:text-muted-dark">
              · {t("emergencyNumbers.onBar")}
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
