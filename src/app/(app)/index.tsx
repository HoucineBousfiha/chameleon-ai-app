// Home (design/Home.png): one fixed screen, nothing to scroll.
// - Top: the brand header (where the every-launch splash lands).
// - Middle: the Record eye, "Add from gallery" under it (photos and videos
//   already on the device, as a new incident), then either the last incidents (up to three, to
//   pick one up again) or, before the first one, a line that says where
//   recordings go. The more incidents, the more the eye shrinks and moves
//   up; on a small phone fewer rows are shown so the eye stays a real
//   button ("View all" has the rest).
// - Bottom: the emergency numbers, pinned just above the tab bar.
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProfileButton } from "@/components/account/profile-button";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { RecordButton } from "@/components/home/record-button";
import {
  HOME_IMPORT_HEIGHT,
  LibraryImportButton,
} from "@/components/incident/library-import-button";
import { IncidentRow } from "@/components/incidents/incident-row";
import { incidentState } from "@/lib/incidents/filter";
import { useIncidentStatuses, useWaitingIds } from "@/lib/incidents/statuses";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { useIncidents, type IncidentSummary } from "@/lib/incidents/repository";
import { grantFreshIncident } from "@/lib/security/evidence-lock";
import { usePalette } from "@/theme/use-palette";

const MAX_RECENT = 3;
// Heights of what goes under the eye (see RecentIncidents, IncidentRow).
const LIST_TOP = 16 + 28; // margin + "Your recent incidents" row
const ROW = 72;
const ROW_GAP = 8;
const PRIVACY_LINE_HEIGHT = 40;
/** The eye never gets smaller than this (its whole height, label included). */
const MIN_EYE_HEIGHT = 250;
const EYE_GAP = 16;

const listHeight = (rows: number) =>
  rows === 0
    ? PRIVACY_LINE_HEIGHT
    : LIST_TOP + rows * ROW + (rows - 1) * ROW_GAP;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { incidents } = useIncidents(MAX_RECENT);
  // The middle area's height, measured: the eye fits any phone, no scroll.
  const [middle, setMiddle] = useState(0);

  // Tab screens end at the tab bar (checked on iOS); a small gap above it,
  // plus the home indicator's inset on iOS.
  const bottom = Platform.OS === "ios" ? insets.bottom + 12 : 16;
  // As many of the last incidents as fit with a full-size eye.
  let rows = Math.min(incidents?.length ?? 0, MAX_RECENT);
  const eyeSpace = (rows: number) =>
    middle - listHeight(rows) - EYE_GAP - HOME_IMPORT_HEIGHT;
  while (rows > 1 && eyeSpace(rows) < MIN_EYE_HEIGHT) {
    rows -= 1;
  }
  const recent = incidents?.slice(0, rows) ?? [];

  return (
    <View className="flex-1">
      <OrganicBackground flow="home" />
      <View className="px-4" style={{ paddingTop: insets.top + 6 }}>
        {/* Always logo on the left, profile on the right, in every
            language (Arabic and Darija included). */}
        <View
          className="flex-row items-center justify-between py-1.5"
          style={{ direction: "ltr" }}
        >
          <BrandLockup variant="horizontal" />
          {/* Comes in with the content at the end of the intro, never over
              the splash animation (the lockup is part of the intro). */}
          <Reveal slot={0}>
            <ProfileButton />
          </Reveal>
        </View>
      </View>

      <View className="flex-1 px-4" style={{ paddingBottom: bottom }}>
        <View
          className="flex-1 justify-center"
          onLayout={(e) => setMiddle(e.nativeEvent.layout.height)}
        >
          {middle > 0 ? (
            <>
              <Reveal slot={0}>
                <RecordButton maxHeight={eyeSpace(recent.length)} />
                <LibraryImportButton
                  variant="home"
                  incidentId={null}
                  existing={0}
                  onAdded={(id) => {
                    // The person just chose these files: they may open it.
                    grantFreshIncident(id);
                    router.push(`/incident/${id}`);
                  }}
                />
              </Reveal>
              <Reveal slot={1}>
                {recent.length > 0 ? (
                  <RecentIncidents incidents={recent} />
                ) : (
                  <PrivacyLine />
                )}
              </Reveal>
            </>
          ) : null}
        </View>

        <Reveal slot={2}>
          <EmergencyStrip screen="home" />
        </Reveal>
      </View>
    </View>
  );
}

/** The latest incidents, to pick one up again, and the way to all of them. */
function RecentIncidents({ incidents }: { incidents: IncidentSummary[] }) {
  const { t } = useTranslation();
  // The same live statuses as the Incidents tab (one shared store).
  const server = useIncidentStatuses();
  const waiting = useWaitingIds();

  return (
    <View className="mt-4">
      <View className="mb-2 flex-row items-center justify-between px-1">
        <AppText
          weight="bold"
          accessibilityRole="header"
          className="text-[15px] text-ink dark:text-ink-dark"
        >
          {incidents.length === 1 ? t("home.lastTitle") : t("home.recentTitle")}
        </AppText>
        <Pressable
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => router.navigate("/incidents")}
        >
          <AppText
            weight="semibold"
            className="text-[14px] text-electric dark:text-electric-dark"
          >
            {t("home.viewAll")}
          </AppText>
        </Pressable>
      </View>
      <View style={{ gap: ROW_GAP }}>
        {incidents.map((incident) => (
          <IncidentRow
            key={incident.id}
            incident={incident}
            state={incidentState(incident, server, waiting)}
          />
        ))}
      </View>
    </View>
  );
}

/** Before the first incident: where recordings go, in one quiet line. */
function PrivacyLine() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <View className="mt-3 flex-row items-center justify-center gap-1.5 px-6">
      <SymbolView
        name={{ ios: "lock.fill", android: "lock" }}
        size={13}
        tintColor={palette.muted}
      />
      <AppText
        weight="medium"
        numberOfLines={2}
        className="shrink text-center text-[13px] text-muted dark:text-muted-dark"
      >
        {t("home.privacy")}
      </AppText>
    </View>
  );
}
