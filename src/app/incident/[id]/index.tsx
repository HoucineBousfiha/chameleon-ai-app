// "Add details" (design/draft-dertails-screen-ui.png): everything about one
// draft incident. Every change is saved on the device at once; there is no
// Save button and nothing to lose. "Analyze with AI" arrives with sign-in,
// upload and the AI pipeline (PLAN.md Phases 3, 6–8).
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";

import { DescriptionField } from "@/components/incident/description-field";
import { EvidenceHero } from "@/components/incident/evidence-hero";
import { LocationRow } from "@/components/incident/location-row";
import { TypeChips } from "@/components/incident/type-chips";
import { VoiceNoteField } from "@/components/incident/voice-note-field";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";
import {
  trackIncidentDeleted,
  trackIncidentUpdated,
} from "@/lib/events/incidents";
import {
  deleteIncident,
  getIncident,
  updateIncident,
  useIncident,
  type IncidentPatch,
} from "@/lib/incidents/repository";
import { Sentry } from "@/lib/sentry";

export default function IncidentDetailsScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident, loading } = useIncident(id);
  const [deleting, setDeleting] = useState(false);

  const commit = useCallback(
    async (patch: IncidentPatch) => {
      try {
        const { revision, changed } = await updateIncident(id, patch);
        // Report the state as stored at this revision (not as typed).
        const stored = await getIncident(id);
        if (stored) trackIncidentUpdated(stored, revision, changed);
      } catch (error) {
        Sentry.captureException(error, {
          tags: { feature: "incident-details" },
        });
        Alert.alert(t("details.saveFailed"));
      }
    },
    [id, t],
  );

  const confirmDelete = () => {
    Alert.alert(t("details.remove.title"), t("details.remove.body"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          setDeleting(true);
          try {
            const removed = await deleteIncident(id);
            if (removed) trackIncidentDeleted(id, removed.evidenceCount);
            router.back();
          } catch (error) {
            setDeleting(false);
            Sentry.captureException(error, {
              tags: { feature: "incident-details" },
            });
            Alert.alert(t("details.remove.failed"));
          }
        },
      },
    ]);
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("details.title")} onBack={() => router.back()} />

      {loading || deleting ? null : !incident ? (
        <View className="flex-1 items-center justify-center px-8">
          <AppText className="text-center text-[16px] text-muted dark:text-muted-dark">
            {t("details.notFound")}
          </AppText>
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        >
          <EvidenceHero incidentId={incident.id} media={incident.media} />

          <SectionTitle>{t("details.voice.title")}</SectionTitle>
          <VoiceNoteField
            incidentId={incident.id}
            voiceNote={incident.voiceNote}
          />

          <SectionTitle>{t("details.description.title")}</SectionTitle>
          <DescriptionField
            value={incident.description}
            onCommit={(description) => commit({ description })}
          />

          <SectionTitle>{t("details.type.title")}</SectionTitle>
          <TypeChips
            value={incident.type}
            onChange={(type) => void commit({ type })}
          />

          <View className="mt-5">
            <LocationRow
              location={incident.location}
              occurredAt={incident.occurredAt}
              onChange={(location) => commit({ location })}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={confirmDelete}
            className="mt-8 items-center rounded-[16px] py-3.5 active:bg-select dark:active:bg-select-dark"
          >
            <AppText
              weight="semibold"
              className="text-[16px] text-danger dark:text-danger-dark"
            >
              {t("details.remove.button")}
            </AppText>
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <AppText
      weight="semibold"
      accessibilityRole="header"
      className="mb-2 mt-6 text-[15px] text-ink dark:text-ink-dark"
      style={{ textAlign: "left" }}
    >
      {children}
    </AppText>
  );
}
