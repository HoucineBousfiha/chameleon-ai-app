// Full-screen viewer for one photo or video of an incident. `at` (seconds)
// starts a video at a moment the report points to.
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { Pulse, Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useIncident, type Evidence } from "@/lib/incidents/repository";
import { recordCustody } from "@/lib/custody/device";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { useEvidenceFile } from "@/lib/vault/vault";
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
        {item ? (
          <OpenedEvidence
            incidentId={id}
            item={item}
            startAt={Number.isFinite(startAt) && startAt > 0 ? startAt : 0}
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

/**
 * The evidence, decrypted on this device for this visit, with "Save a
 * copy": the readable file goes to the system share sheet (Save Video,
 * Files…) only when the person asks. Nothing else ever leaves the vault
 * readable.
 */
function OpenedEvidence({
  incidentId,
  item,
  startAt,
}: {
  incidentId: string;
  item: Evidence;
  startAt: number;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { uri, failed } = useEvidenceFile(item);
  const [saving, setSaving] = useState(false);

  // Chain of custody: opened on this device, once per visit.
  const logged = useRef(false);
  useEffect(() => {
    if (!uri || logged.current) return;
    logged.current = true;
    void recordCustody(incidentId, item.id, "opened", { kind: item.kind });
  }, [incidentId, item.id, item.kind, uri]);

  const saveCopy = async () => {
    if (!uri) return;
    setSaving(true);
    try {
      const sharing = await import("expo-sharing");
      await sharing.shareAsync(uri, {
        mimeType: item.mime,
        dialogTitle: t("viewer.saveCopy"),
      });
      await recordCustody(incidentId, item.id, "copy_saved", { kind: item.kind });
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "save-evidence" } });
      showToast(t("viewer.saveFailed"), "error");
    } finally {
      setSaving(false);
    }
  };

  if (failed) {
    return (
      <View className="flex-1 items-center justify-center px-10">
        <AppText className="text-center text-[15px] text-on-electric">
          {t("viewer.openFailed")}
        </AppText>
      </View>
    );
  }
  if (!uri) {
    return (
      <SkeletonScreen>
        <View style={StyleSheet.absoluteFill} className="items-center justify-center">
          <Skeleton width={220} height={220} radius={24} />
        </View>
      </SkeletonScreen>
    );
  }
  return (
    <>
      {item.kind === "video" ? (
        <VideoPlayback uri={uri} startAt={startAt} />
      ) : (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          accessible={false}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("viewer.saveCopy")}
        accessibilityHint={t("viewer.saveHint")}
        accessibilityState={{ busy: saving, disabled: saving }}
        disabled={saving}
        hitSlop={8}
        onPress={() => void saveCopy()}
        className="absolute end-4 h-11 flex-row items-center gap-2 rounded-full bg-scrim px-4 active:opacity-70"
        style={{ top: insets.top + 8 }}
      >
        <Pulse active={saving} className="flex-row items-center gap-2">
          <SymbolView
            name={{ ios: "square.and.arrow.down", android: "download" }}
            size={18}
            tintColor={palette.onElectric}
          />
          <AppText weight="semibold" className="text-[14px] text-on-electric">
            {t("viewer.saveCopy")}
          </AppText>
        </Pulse>
      </Pressable>
    </>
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
