// Home (design/Home.png): one fixed screen, nothing to scroll.
// - Top: the brand header (where the every-launch splash lands).
// - Middle: the Record eye, centred and sized to the space left, then either
//   the last incident (to pick it up again) or, before the first one, a line
//   that says where recordings go.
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
import { IncidentRow } from "@/components/incidents/incident-row";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { useIncidents, type IncidentSummary } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";

/** Room kept under the eye for the last incident, or the privacy line. */
const LAST_INCIDENT_HEIGHT = 120;
const PRIVACY_LINE_HEIGHT = 40;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { incidents } = useIncidents(1);
  const last = incidents?.[0] ?? null;
  // The middle area's height, measured: the eye fits any phone, no scroll.
  const [middle, setMiddle] = useState(0);

  // Tab screens end at the tab bar (checked on iOS); a small gap above it,
  // plus the home indicator's inset on iOS.
  const bottom = Platform.OS === "ios" ? insets.bottom + 12 : 16;
  const below = last ? LAST_INCIDENT_HEIGHT : PRIVACY_LINE_HEIGHT;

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
          <ProfileButton />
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
                <RecordButton maxHeight={middle - below - 16} />
              </Reveal>
              <Reveal slot={1}>
                {last ? <LastIncident incident={last} /> : <PrivacyLine />}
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

/** The latest incident, to pick it up again, and the way to all of them. */
function LastIncident({ incident }: { incident: IncidentSummary }) {
  const { t } = useTranslation();

  return (
    <View className="mt-4">
      <View className="mb-2 flex-row items-center justify-between px-1">
        <AppText
          weight="bold"
          accessibilityRole="header"
          className="text-[15px] text-ink dark:text-ink-dark"
        >
          {t("home.lastTitle")}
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
      <IncidentRow incident={incident} />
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
