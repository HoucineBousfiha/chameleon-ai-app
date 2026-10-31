// Manage an incident's photos and videos (the hero's "Edit"): view, delete
// one, record more into the same incident, or add some from the gallery.
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { LibraryImportButton } from "@/components/incident/library-import-button";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { trackEvidenceDeleted } from "@/lib/events/incidents";
import { formatDateTime, formatDuration } from "@/lib/incidents/presentation";
import {
  deleteEvidence,
  useIncident,
  type Evidence,
} from "@/lib/incidents/repository";
import { useVideoThumbnail } from "@/lib/media/use-video-thumbnail";
import { useEvidenceFile } from "@/lib/vault/vault";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";
import { goBack } from "@/lib/navigation";

export default function IncidentEvidenceScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident } = useIncident(id);

  const remove = (item: Evidence) => {
    Alert.alert(t("evidence.removeTitle"), t("evidence.removeBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            const removed = await deleteEvidence(item.id);
            if (removed) {
              trackEvidenceDeleted(id, item.id, item.kind);
              showToast(t("toast.evidenceDeleted"));
            }
          } catch (error) {
            Sentry.captureException(error, { tags: { feature: "evidence" } });
          }
        },
      },
    ]);
  };

  const media = incident?.media ?? [];

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("evidence.title")} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        >
          {incident && media.length === 0 ? (
            <AppText className="py-10 text-center text-[15px] text-muted dark:text-muted-dark">
              {t("evidence.empty")}
            </AppText>
          ) : (
            <View className="gap-2">
              {media.map((item) => (
                <EvidenceItem
                  key={item.id}
                  incidentId={id}
                  item={item}
                  onRemove={() => remove(item)}
                />
              ))}
            </View>
          )}

          <View className="mt-6">
            <PrimaryButton
              label={t("evidence.add")}
              onPress={() =>
                router.push({ pathname: "/record", params: { incidentId: id } })
              }
            />
            {incident ? (
              <LibraryImportButton
                incidentId={id}
                existing={media.length + (incident.voiceNote ? 1 : 0)}
              />
            ) : null}
          </View>
        </ScrollView>
      </EvidenceGate>
    </View>
  );
}

function EvidenceItem({
  incidentId,
  item,
  onRemove,
}: {
  incidentId: string;
  item: Evidence;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  // Stored encrypted: shown from this session's readable copy.
  const { uri } = useEvidenceFile(item);
  const thumbnail = useVideoThumbnail(item.kind === "video" ? uri : null);
  const label =
    item.kind === "video" ? t("evidence.video") : t("evidence.photo");
  const meta = [
    item.kind === "video" && item.durationMs != null
      ? formatDuration(item.durationMs)
      : null,
    // From the gallery without a date: when it was added says nothing.
    item.origin === "library_undated"
      ? t("evidence.undated")
      : formatDateTime(item.capturedAt, locale),
    item.origin === "camera" ? null : t("evidence.fromLibrary"),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-2.5 dark:border-line-dark dark:bg-sheet-dark">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${meta}`}
        onPress={() => router.push(`/incident/${incidentId}/media/${item.id}`)}
        className="flex-1 flex-row items-center gap-3 active:opacity-80"
      >
        <Image
          source={item.kind === "video" ? thumbnail : uri ? { uri } : null}
          style={{
            width: 64,
            height: 64,
            borderRadius: 12,
            backgroundColor: palette.camera,
          }}
          contentFit="cover"
          accessible={false}
        />
        <View className="flex-1">
          <AppText
            weight="semibold"
            className="text-[15px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {label}
          </AppText>
          <AppText
            className="mt-0.5 text-[13px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {meta}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("common.delete")}, ${label}`}
        hitSlop={8}
        onPress={onRemove}
        className="h-10 w-10 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
      >
        <SymbolView
          name={{ ios: "trash", android: "delete" }}
          size={18}
          tintColor={palette.danger}
        />
      </Pressable>
    </View>
  );
}
