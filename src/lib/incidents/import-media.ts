import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { videoCreationDate } from "../../../modules/video-compress";
import { trackCaptureSaved } from "@/lib/events/incidents";
import { IMPORT_VIDEO_MAX_SECONDS } from "@/lib/incidents/model";
import {
  countEvidence,
  EvidenceTooLargeError,
  saveCapture,
  type Capture,
  type SavedEvidence,
} from "@/lib/incidents/repository";
import {
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_ITEMS,
} from "@/lib/incidents/submission";
import { exifDate, plausibleDate } from "@/lib/media/exif-date";
import { readVideoMetadata } from "@/lib/media/video-metadata";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

// Photos and videos the person already has (filmed with the device's own
// camera, received, recorded earlier), added from the system photo picker.
// No photo-library permission: the picker hands over only what's chosen.
//
// Each file is saved like a camera capture (fingerprinted, reduced to 720p
// on iOS, encrypted, its readable copy deleted), except that it's marked as
// coming from the library and keeps the time stored in the file: a photo's
// EXIF date, a video's creation date. Without one, it's marked undated, so
// nothing later presents the time it was added as when it was taken. The
// device's current position is never attached: it isn't where it happened.

const EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "heic",
  "heif",
  "webp",
  "mov",
  "mp4",
]);

type Skip = "long" | "large" | "unsupported" | "failed";

export type ImportOutcome = {
  /** The incident the files went to (new when none was given), or null. */
  incidentId: string | null;
  added: number;
  skipped: Record<Skip, number>;
  /** The last file saved, to show it (the camera's last capture). */
  last: { item: SavedEvidence["item"]; kind: "photo" | "video" } | null;
};

async function takenAt(
  asset: ImagePicker.ImagePickerAsset,
): Promise<Date | null> {
  if (asset.type === "video") {
    const iso = await videoCreationDate(asset.uri);
    const date = iso ? new Date(iso) : null;
    return date && plausibleDate(date) ? date : null;
  }
  return exifDate(asset.exif);
}

const extensionOf = (uri: string) =>
  (uri.split("?")[0].split(".").pop() ?? "").toLowerCase();

function discard(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The picker's copies are in the cache, cleared by the system.
  }
}

/** One picked file as a capture, or why it can't be added. */
async function toCapture(
  asset: ImagePicker.ImagePickerAsset,
): Promise<Capture | Skip> {
  const isVideo = asset.type === "video" || asset.type === "pairedVideo";
  if (!EXTENSIONS.has(extensionOf(asset.uri))) return "unsupported";
  if (
    isVideo &&
    asset.duration != null &&
    asset.duration > IMPORT_VIDEO_MAX_SECONDS * 1000 + 500
  ) {
    return "long";
  }
  const date = await takenAt(asset);
  const base = {
    uri: asset.uri,
    capturedAt: date ?? new Date(),
    origin: date ? ("library" as const) : ("library_undated" as const),
    maxBytes: MAX_EVIDENCE_BYTES,
  };
  if (!isVideo) {
    return {
      ...base,
      kind: "photo",
      width: asset.width || null,
      height: asset.height || null,
    };
  }
  // Sound isn't known from the picker; read from the file (never "silent"
  // by guess, see readVideoMetadata).
  const metadata = await readVideoMetadata(asset.uri);
  return {
    ...base,
    kind: "video",
    durationMs: metadata.durationMs ?? asset.duration ?? null,
    width: metadata.width ?? (asset.width || null),
    height: metadata.height ?? (asset.height || null),
    hasAudio: metadata.hasAudio,
  };
}

/** Oldest first, so the incident's files keep the order they were taken. */
function byDate(captures: Capture[]) {
  return [...captures].sort(
    (a, b) => a.capturedAt.getTime() - b.capturedAt.getTime(),
  );
}

/**
 * Adds photos and videos from the library to an incident, or to a new one
 * (`incidentId` null). The picker never allows more files than an analysis
 * can send ("full": no room left). `onProgress` follows the saving, file by
 * file. Null when nothing was picked.
 */
export async function importFromLibrary(
  incidentId: string | null,
  onProgress: (done: number, total: number) => void,
): Promise<ImportOutcome | "full" | null> {
  const existing = incidentId ? await countEvidence(incidentId) : 0;
  if (existing >= MAX_EVIDENCE_ITEMS) return "full";
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images", "videos"],
    allowsMultipleSelection: true,
    selectionLimit: MAX_EVIDENCE_ITEMS - existing,
    orderedSelection: true,
    exif: true,
    // The original file, not a converted copy: its fingerprint is the
    // original's, and a video keeps its creation date (saveCapture still
    // reduces anything above 720p).
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
    // A file kept only in iCloud is downloaded, rather than failing.
    shouldDownloadFromNetwork: true,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const skipped: Record<Skip, number> = {
    long: 0,
    large: 0,
    unsupported: 0,
    failed: 0,
  };
  const captures: Capture[] = [];
  for (const asset of result.assets.slice(0, MAX_EVIDENCE_ITEMS - existing)) {
    const capture = await toCapture(asset).catch(() => "failed" as const);
    if (typeof capture === "string") {
      skipped[capture]++;
      discard(asset.uri);
    } else {
      captures.push(capture);
    }
  }

  let id = incidentId;
  let added = 0;
  let last: ImportOutcome["last"] = null;
  const ordered = byDate(captures);
  onProgress(0, ordered.length);
  for (const [i, capture] of ordered.entries()) {
    try {
      const saved = await saveCapture(id, capture);
      id = saved.incidentId;
      added++;
      if (capture.kind === "photo" || capture.kind === "video") {
        last = { item: saved.item, kind: capture.kind };
      }
      trackCaptureSaved(capture, saved);
    } catch (error) {
      if (error instanceof EvidenceTooLargeError) skipped.large++;
      else {
        skipped.failed++;
        Sentry.captureException(error, { tags: { feature: "import" } });
      }
    }
    onProgress(i + 1, ordered.length);
  }
  return { incidentId: id, added, skipped, last };
}

/**
 * Picking and saving, with its progress and the one toast it may need (a
 * success shows on screen: the files appear, or the new incident opens).
 * `beforeImport` false: nothing is opened (e.g. the disclaimer wasn't
 * accepted). `onAdded` gets the outcome once at least one file is in.
 */
export function useLibraryImport(options: {
  /** A function when it changes without a render (the camera's session). */
  incidentId: string | null | (() => string | null);
  beforeImport?: () => Promise<boolean>;
  onAdded?: (outcome: ImportOutcome & { incidentId: string }) => void;
}) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [picking, setPicking] = useState(false);

  const start = async () => {
    setPicking(true);
    try {
      if (options.beforeImport && !(await options.beforeImport())) return;
      const outcome = await importFromLibrary(
        typeof options.incidentId === "function"
          ? options.incidentId()
          : options.incidentId,
        (done, total) => setProgress({ done, total }),
      );
      if (!outcome) return;
      if (outcome === "full") {
        showToast(t("import.full", { count: MAX_EVIDENCE_ITEMS }), "info");
        return;
      }
      const { skipped } = outcome;
      if (outcome.added === 0 && skipped.failed > 0) {
        showToast(t("import.failed"), "error");
      } else if (skipped.failed > 0) {
        showToast(t("import.someFailed", { count: skipped.failed }), "error");
      } else if (skipped.long > 0) {
        showToast(
          t("import.tooLong", { minutes: IMPORT_VIDEO_MAX_SECONDS / 60 }),
          "info",
        );
      } else if (skipped.large > 0) {
        showToast(t("import.tooLarge"), "info");
      } else if (skipped.unsupported > 0) {
        showToast(t("import.unsupported"), "info");
      }
      if (outcome.incidentId && outcome.added > 0) {
        options.onAdded?.({ ...outcome, incidentId: outcome.incidentId });
      }
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "import" } });
      showToast(t("import.pickerFailed"), "error");
    } finally {
      setPicking(false);
      setProgress(null);
    }
  };

  return { start, busy: picking, progress };
}
