// "Add details" (design/draft-dertails-screen-ui.png): everything about one
// draft incident. Every change is saved on the device at once; there is no
// Save button and nothing to lose. "Analyze with AI" needs an account; it
// uploads this incident's evidence and opens the report (PLAN.md 6–9).
import { useAuth } from "@clerk/expo";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";

import { AnalyzeButton } from "@/components/incident/analyze-button";
import { DescriptionField } from "@/components/incident/description-field";
import { EvidenceHero } from "@/components/incident/evidence-hero";
import { LocationRow } from "@/components/incident/location-row";
import { TypeChips } from "@/components/incident/type-chips";
import { VoiceNoteField } from "@/components/incident/voice-note-field";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { EvidenceGate } from "@/components/security/evidence-gate";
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
import { deleteServerCopy } from "@/lib/reports/api";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { goBack } from "@/lib/navigation";

export default function IncidentDetailsScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident, loading } = useIncident(id);
  const { getToken } = useAuth();
  const [deleting, setDeleting] = useState(false);

  // "Draft saved", once, when leaving after something changed during this
  // visit (any edit bumps the revision). Not on every autosave.
  const startRevision = useRef<number | null>(null);
  const deleted = useRef(false);
  useEffect(() => {
    if (incident && startRevision.current === null) {
      startRevision.current = incident.revision;
    }
  }, [incident]);
  useEffect(
    () => () => {
      const start = startRevision.current;
      if (start === null || deleted.current) return;
      // Give the description's final autosave (on unmount) time to land.
      setTimeout(() => {
        void getIncident(id).then((latest) => {
          if (latest && latest.revision > start) {
            showToast(t("toast.draftSaved"));
          }
        });
      }, 400);
    },
    [id, t],
  );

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
        showToast(t("details.saveFailed"), "error");
      }
    },
    [id, t],
  );

  const confirmDelete = () => {
    // Sent for analysis: the copy on our servers goes too.
    const uploaded = incident?.analysisRequestedAt != null;
    Alert.alert(
      t("details.remove.title"),
      uploaded ? t("details.remove.bodyUploaded") : t("details.remove.body"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            // Server first: if it can't be reached, nothing is deleted and the
            // person can try again. Signed out, the server copy goes with the
            // account (Settings → Profile → Delete account).
            if (uploaded) {
              const server = await deleteServerCopy(() => getToken(), id);
              if (server === "failed") {
                showToast(t("details.remove.serverFailed"), "error");
                return;
              }
            }
            setDeleting(true);
            deleted.current = true;
            try {
              const removed = await deleteIncident(id);
              if (removed) {
                trackIncidentDeleted(id, removed.evidenceCount);
                showToast(t("toast.draftDeleted"));
              }
              goBack();
            } catch (error) {
              deleted.current = false;
              setDeleting(false);
              Sentry.captureException(error, {
                tags: { feature: "incident-details" },
              });
              showToast(t("details.remove.failed"), "error");
            }
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("details.title")} onBack={goBack} />

      {loading || deleting ? null : !incident ? (
        <View className="flex-1 items-center justify-center px-8">
          <AppText className="text-center text-[16px] text-muted dark:text-muted-dark">
            {t("details.notFound")}
          </AppText>
        </View>
      ) : (
        <EvidenceGate incidentId={incident.id}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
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

            <View className="mt-8">
              <AnalyzeButton incident={incident} />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={confirmDelete}
              className="mt-4 items-center rounded-[16px] py-3.5 active:bg-select dark:active:bg-select-dark"
            >
              <AppText
                weight="semibold"
                className="text-[16px] text-danger dark:text-danger-dark"
              >
                {t("details.remove.button")}
              </AppText>
            </Pressable>
          </ScrollView>
        </EvidenceGate>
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
