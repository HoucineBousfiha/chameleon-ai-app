import { File, Paths } from "expo-file-system";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Pulse } from "@/components/ui/skeleton";
import { trackCaptureSaved } from "@/lib/events/incidents";
import { saveCapture, type Capture } from "@/lib/incidents/repository";
import { readVideoMetadata } from "@/lib/media/video-metadata";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { uuid } from "@/lib/uuid";
import { usePalette } from "@/theme/use-palette";

// Development builds only (rendered behind __DEV__): adds an existing video
// file to the incident as evidence, to test the analysis without filming.
// Saved exactly like a camera capture (moved into the incident's folder,
// fingerprinted, evidence event sent), so the rest of the app can't tell
// the difference except for the capture time, which is the time of import.

const EXTENSIONS = new Set(["mov", "mp4"]);

export function DevVideoUpload({ incidentId }: { incidentId: string }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const picked = await File.pickFileAsync({
      mimeTypes: ["video/mp4", "video/quicktime"],
    });
    if (picked.canceled) return;

    const extension = picked.result.extension.replace(".", "").toLowerCase();
    if (!EXTENSIONS.has(extension)) {
      showToast(t("details.dev.unsupported"), "info");
      return;
    }

    setBusy(true);
    try {
      // A copy in the cache, like a camera file: saveCapture moves it into
      // the incident's folder (the picked file may be read-only).
      const copy = new File(Paths.cache, `${uuid()}.${extension}`);
      await picked.result.copy(copy);
      const metadata = await readVideoMetadata(copy.uri);
      const capture: Capture = {
        uri: copy.uri,
        kind: "video",
        capturedAt: new Date(),
        ...metadata,
      };
      const saved = await saveCapture(incidentId, capture);
      trackCaptureSaved(capture, saved);
      showToast(t("details.dev.added"));
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "dev-upload" } });
      showToast(t("record.saveFailed"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("details.dev.uploadVideo")}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => void pick()}
      className="mt-3 h-[44px] flex-row items-center justify-center gap-2 rounded-full border border-dashed border-control active:opacity-70 dark:border-control-dark"
    >
      <Pulse active={busy} className="flex-row items-center gap-2">
        <SymbolView
          name={{ ios: "square.and.arrow.down", android: "upload_file" }}
          size={16}
          tintColor={palette.muted}
        />
        <AppText
          weight="semibold"
          className="text-[14px] text-muted dark:text-muted-dark"
        >
          {t("details.dev.uploadVideo")}
        </AppText>
      </Pulse>
    </Pressable>
  );
}
