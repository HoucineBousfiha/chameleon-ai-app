// "Add details" (design/draft-dertails-screen-ui.png): everything about one
// draft incident. Every change is saved on the device at once; there is no
// Save button and nothing to lose. "Analyze with AI" needs an account; it
// uploads this incident's evidence and opens the report (PLAN.md 6–9).
import { useAuth } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SymbolView } from "expo-symbols";
import { Alert, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AnalyzeButton } from "@/components/incident/analyze-button";
import { DescriptionField } from "@/components/incident/description-field";
import { IncidentDetailsSkeleton } from "@/components/incident/details-skeleton";
import { EvidenceHero } from "@/components/incident/evidence-hero";
import { LibraryImportButton } from "@/components/incident/library-import-button";
import { LocationRow } from "@/components/incident/location-row";
import { OccurredAtRow } from "@/components/incident/occurred-at-row";
import { ReportSection } from "@/components/incident/report-section";
import { TypeChips } from "@/components/incident/type-chips";
import { VoiceNoteField } from "@/components/incident/voice-note-field";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { KeyboardAwareScrollView } from "@/components/ui/keyboard-aware";
import { KeyboardStickyFooter } from "@/components/ui/keyboard-sticky-footer";
import { PageSection } from "@/components/ui/page-section";
import {
  trackIncidentDeleted,
  trackIncidentUpdated,
} from "@/lib/events/incidents";
import {
  deleteIncident,
  getIncident,
  updateIncident,
  useIncident,
  type Evidence,
  type IncidentPatch,
} from "@/lib/incidents/repository";
import { isDated } from "@/lib/incidents/model";
import { deleteServerCopy } from "@/lib/reports/api";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { goBack } from "@/lib/navigation";
import { usePalette } from "@/theme/use-palette";

/** When the app's camera last took a photo or video here (gallery files don't count). */
function latestCameraCapture(media: Evidence[]): string | null {
  const times = media
    .filter((e) => e.origin === "camera")
    .map((e) => Date.parse(e.capturedAt));
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}

export default function IncidentDetailsScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident, loading } = useIncident(id);
  const { getToken } = useAuth();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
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

      {deleting ? null : loading ? (
        <IncidentDetailsSkeleton />
      ) : !incident ? (
        <View className="flex-1 items-center justify-center px-8">
          <AppText className="text-center text-[16px] text-muted dark:text-muted-dark">
            {t("details.notFound")}
          </AppText>
        </View>
      ) : (
        <EvidenceGate incidentId={incident.id}>
          <KeyboardAwareScrollView
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode="interactive"
            contentContainerStyle={{
              paddingHorizontal: 16,
              // Room for the sticky Analyze bar.
              paddingBottom: 112 + insets.bottom,
            }}
          >
            <EvidenceHero incidentId={incident.id} media={incident.media} />
            <LibraryImportButton incidentId={incident.id} />

            {/* Its AI report and where to go from it, once sent. */}
            <ReportSection incident={incident} />

            {/* The person's own account: speak it or type it, both optional. */}
            <PageSection
              title={t("details.context.title")}
              tag={t("details.context.optional")}
              note={t("details.context.note")}
            >
              <View className="mt-2">
                <VoiceNoteField
                  incidentId={incident.id}
                  voiceNote={incident.voiceNote}
                />
              </View>
              <View
                className="my-3 flex-row items-center gap-3"
                accessible={false}
              >
                <View className="h-px flex-1 bg-line dark:bg-line-dark" />
                <AppText className="text-[13px] text-muted dark:text-muted-dark">
                  {t("details.context.or")}
                </AppText>
                <View className="h-px flex-1 bg-line dark:bg-line-dark" />
              </View>
              <DescriptionField
                value={incident.description}
                onCommit={(description) => commit({ description })}
              />
            </PageSection>

            <PageSection
              title={t("details.type.title")}
              note={t("details.type.note")}
            >
              <View className="mt-2">
                <TypeChips
                  value={incident.type}
                  onChange={(type) => void commit({ type })}
                />
              </View>
            </PageSection>

            <PageSection
              title={t("details.time.sectionTitle")}
              note={t("details.time.note")}
            >
              <View className="mt-2">
                <OccurredAtRow
                  occurredAt={incident.occurredAt}
                  source={incident.occurredAtSource}
                  hasDatedEvidence={incident.media.some((e) =>
                    isDated(e.origin),
                  )}
                  onChange={(occurredAt) => commit({ occurredAt })}
                />
              </View>
            </PageSection>

            <PageSection
              title={t("details.location.sectionTitle")}
              note={t("details.location.note")}
            >
              <View className="mt-2">
                <LocationRow
                  location={incident.location}
                  cameraCapturedAt={latestCameraCapture(incident.media)}
                  onChange={(location) => commit({ location })}
                />
              </View>
            </PageSection>

            {/* Chain of custody: what happened to this evidence, and whether
                the record is intact. */}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: "/incident/[id]/custody", params: { id: incident.id } })
              }
              className="mt-8 flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet px-4 py-3.5 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
            >
              <SymbolView
                name={{ ios: "list.bullet.clipboard", android: "fact_check" }}
                size={18}
                tintColor={palette.electric}
              />
              <View className="flex-1">
                <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                  {t("custody.title")}
                </AppText>
                <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                  {t("custody.entryHint")}
                </AppText>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={confirmDelete}
              className="mt-8 flex-row items-center justify-center gap-2 rounded-[16px] border border-line py-3.5 active:bg-select dark:border-line-dark dark:active:bg-select-dark"
            >
              <SymbolView
                name={{ ios: "trash", android: "delete" }}
                size={16}
                tintColor={palette.danger}
              />
              <AppText
                weight="semibold"
                className="text-[16px] text-danger dark:text-danger-dark"
              >
                {t("details.remove.button")}
              </AppText>
            </Pressable>
          </KeyboardAwareScrollView>
          {/* The main action stays in reach, like "Update report". */}
          <KeyboardStickyFooter>
            <AnalyzeButton incident={incident} />
          </KeyboardStickyFooter>
        </EvidenceGate>
      )}
    </View>
  );
}
