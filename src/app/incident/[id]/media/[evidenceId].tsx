// Full-screen viewer for one photo or video of an incident. `at` (seconds)
// starts a video at a moment the report points to.
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useVideoPlayer, VideoView } from "expo-video";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EvidenceGate } from "@/components/security/evidence-gate";
import { useIncident } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";
import { goBack } from "@/lib/navigation";

export default function EvidenceViewerScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { id, evidenceId, at } = useLocalSearchParams<{
    id: string;
    evidenceId: string;
    at?: string;
  }>();
  const startAt = Number(at);
  const { incident } = useIncident(id);
  const item = incident?.media.find((e) => e.id === evidenceId) ?? null;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.camera }}>
      <StatusBar style="light" />
      <EvidenceGate incidentId={id} tone="camera">
        {item?.kind === "video" ? (
          <VideoPlayback
            uri={item.uri}
            startAt={Number.isFinite(startAt) && startAt > 0 ? startAt : 0}
          />
        ) : item ? (
          <Image
            source={{ uri: item.uri }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessible={false}
          />
        ) : null}
      </EvidenceGate>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("viewer.close")}
        hitSlop={8}
        onPress={goBack}
        className="absolute start-4 h-11 w-11 items-center justify-center rounded-full bg-scrim active:opacity-70"
        style={{ top: insets.top + 8 }}
      >
        <SymbolView
          name={{ ios: "xmark", android: "close" }}
          size={20}
          tintColor={palette.onElectric}
        />
      </Pressable>
    </View>
  );
}

function VideoPlayback({ uri, startAt }: { uri: string; startAt: number }) {
  const player = useVideoPlayer({ uri }, (p) => {
    if (startAt > 0) p.currentTime = startAt;
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls
    />
  );
}
