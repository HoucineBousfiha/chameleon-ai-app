// Home (design/Home.png): the brand header (where the every-launch splash
// lands), the Record button, the latest incidents from the device, and the
// emergency numbers.
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProfileButton } from "@/components/account/profile-button";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { RecordButton } from "@/components/home/record-button";
import { IncidentRow } from "@/components/incidents/incident-row";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { useIncidents } from "@/lib/incidents/repository";

const RECENT_LIMIT = 3;

export default function HomeScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { incidents } = useIncidents(RECENT_LIMIT);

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

      {/* On iOS the first ScrollView clears the tab bar automatically. */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
      >
        <Reveal slot={0}>
          <View className="py-5">
            <RecordButton />
          </View>
        </Reveal>

        {incidents && incidents.length > 0 ? (
          <Reveal slot={1}>
            <View className="mb-6">
              <View className="mb-2 flex-row items-center justify-between px-1">
                <AppText
                  weight="bold"
                  accessibilityRole="header"
                  className="text-[17px] text-ink dark:text-ink-dark"
                >
                  {t("home.recentTitle")}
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
              <View className="gap-2">
                {incidents.map((incident) => (
                  <IncidentRow key={incident.id} incident={incident} />
                ))}
              </View>
            </View>
          </Reveal>
        ) : null}

        <Reveal slot={2}>
          <EmergencyStrip screen="home" />
        </Reveal>
      </ScrollView>
    </View>
  );
}
