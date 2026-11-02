import { CameraView, type CameraType } from "expo-camera";
import { Paths } from "expo-file-system";
import { useKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, StyleSheet, View } from "react-native";
import { GestureDetector, usePinchGesture } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  CameraChrome,
  MAX_VIDEO_SECONDS,
  RoundButton,
  type CameraNotice,
} from "@/components/record/camera-chrome";
import {
  LastCapture,
  type LastCaptureInfo,
} from "@/components/record/last-capture";
import { useSceneLocation } from "@/lib/scene-location";
import { Pulse } from "@/components/ui/skeleton";
import { useLibraryImport } from "@/lib/incidents/import-media";
import type { RecordMode } from "@/lib/fast-access/links";
import { haptic } from "@/lib/haptics";
import {
  trackCaptureSaved,
  trackIncidentUpdated,
} from "@/lib/events/incidents";
import {
  discardCapture,
  saveCapture,
  updateIncident,
  type Capture,
} from "@/lib/incidents/repository";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";

type Mode = RecordMode;

/** The timer turns red and the phone buzzes this long before the limit. */
const WARN_BEFORE_END_S = 10;
const NOTICE_MS = 1800;
const LIMIT_NOTICE_MS = 4500;
/** Below this, warn that recording may stop early (720p ≈ 1.5 MB/s). */
const LOW_STORAGE_BYTES = 500 * 1024 * 1024;
/** How fast a pinch zooms (share of the camera's max zoom per 1× pinch). */
const PINCH_ZOOM_SPEED = 0.4;

function hasLowStorage() {
  try {
    return Paths.availableDiskSpace < LOW_STORAGE_BYTES;
  } catch {
    return false;
  }
}

/**
 * The record screen's camera (design/record-screen.png), built for someone
 * filming under stress, eyes on the scene rather than the phone:
 * - the screen never sleeps while it's open (a lock would end the clip);
 * - every start, stop, save and failure is felt (haptics), not only seen;
 * - the clip limit is visible and announced before it's reached;
 * - pinch to zoom (number plates, faces at a distance);
 * - the scene's location (if already allowed) is saved with the first capture;
 * - the last capture and the count show what's kept; tap it to finish;
 * - before the first capture, that place opens the gallery instead: photos
 *   and videos already on the device join the same incident (marked as
 *   from the gallery, never given the scene's location: they weren't
 *   taken here, now).
 * Every capture is saved as evidence right away; the first one creates the
 * incident draft (with the scene's location) and the next ones join it.
 */
export function CameraCapture({
  hasMicrophone,
  initialMode,
  incidentId: existingIncidentId,
  beforeSave,
  onClose,
}: {
  hasMicrophone: boolean;
  /** From a fast-access link (quick action, widget...); video otherwise. */
  initialMode: Mode;
  /** Add to this incident instead of starting a new one. */
  incidentId: string | null;
  /**
   * Asked before each save; false discards the capture (e.g. the disclaimer
   * wasn't accepted yet).
   */
  beforeSave?: () => Promise<boolean>;
  /** The session's incident, or null when nothing was saved. */
  onClose: (incidentId: string | null) => void;
}) {
  useKeepAwake();
  const { t } = useTranslation();
  const { palette } = usePalette();
  const camera = useRef<CameraView>(null);
  const sceneLocation = useSceneLocation();

  const [mode, setMode] = useState<Mode>(initialMode);
  // Another link while the camera is open (e.g. "Take photo" from the
  // widget): switch to its mode, unless a video is being recorded.
  const [linkedMode, setLinkedMode] = useState(initialMode);
  const [facing, setFacing] = useState<CameraType>("back");
  const [light, setLight] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [lastCapture, setLastCapture] = useState<LastCaptureInfo | null>(null);
  const [notice, setNotice] = useState<CameraNotice>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [lowStorage] = useState(hasLowStorage);
  if (linkedMode !== initialMode) {
    setLinkedMode(initialMode);
    if (!recording) setMode(initialMode);
  }

  // The session's incident: null until the first capture is saved.
  const incidentId = useRef<string | null>(existingIncidentId);
  const closeAfterSave = useRef(false);

  const save = useCallback(
    async (capture: Capture) => {
      setSaving(true);
      try {
        if (beforeSave && !(await beforeSave())) {
          // Not kept: the temporary file goes too.
          discardCapture(capture);
          return;
        }
        const saved = await saveCapture(incidentId.current, capture);
        incidentId.current = saved.incidentId;
        setSavedCount((count) => count + 1);
        if (capture.kind === "photo" || capture.kind === "video") {
          setLastCapture({ item: saved.item, kind: capture.kind });
        }
        trackCaptureSaved(capture, saved);
        haptic.saved();
        setNotice((current) => (current === "limit" ? current : "saved"));

        // A new incident gets the place it was filmed at.
        if (saved.isNewIncident && sceneLocation) {
          try {
            const { revision, changed } = await updateIncident(
              saved.incidentId,
              { location: sceneLocation },
            );
            trackIncidentUpdated(
              {
                id: saved.incidentId,
                type: null,
                description: null,
                location: sceneLocation,
              },
              revision,
              changed,
            );
          } catch (error) {
            // The details screen can still add it.
            Sentry.captureException(error, { tags: { feature: "record" } });
          }
        }
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "record" } });
        haptic.failed();
        setNotice("failed");
      } finally {
        setSaving(false);
        if (closeAfterSave.current) onClose(incidentId.current);
      }
    },
    [beforeSave, onClose, sceneLocation],
  );

  const gallery = useLibraryImport({
    incidentId: () => incidentId.current,
    beforeImport: beforeSave,
    onAdded: (outcome) => {
      incidentId.current = outcome.incidentId;
      setSavedCount((count) => count + outcome.added);
      if (outcome.last) setLastCapture(outcome.last);
      haptic.saved();
      setNotice((current) => (current === "limit" ? current : "saved"));
    },
  });

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(
      () => setNotice(null),
      notice === "limit" ? LIMIT_NOTICE_MS : NOTICE_MS,
    );
    return () => clearTimeout(id);
  }, [notice]);

  // Recording timer.
  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
    return () => clearInterval(id);
  }, [recording]);

  // Buzz once, ten seconds before the clip limit.
  const remainingS = MAX_VIDEO_SECONDS - Math.floor(elapsedMs / 1000);
  const ending = recording && remainingS <= WARN_BEFORE_END_S;
  useEffect(() => {
    if (ending) haptic.warning();
  }, [ending]);

  // Leaving the app ends the clip (it is still saved).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" && recording) camera.current?.stopRecording();
    });
    return () => sub.remove();
  }, [recording]);

  // Pinch anywhere on the preview to zoom, during a recording too. The
  // gesture runs on the UI thread, so it reads the zoom from a shared copy.
  const zoomNow = useSharedValue(0);
  const pinchStart = useSharedValue(0);
  useEffect(() => {
    zoomNow.set(zoom);
  }, [zoom, zoomNow]);
  const pinch = usePinchGesture({
    onBegin: () => {
      "worklet";
      pinchStart.set(zoomNow.get());
    },
    onUpdate: (event) => {
      "worklet";
      const next = Math.min(
        1,
        Math.max(0, pinchStart.get() + (event.scale - 1) * PINCH_ZOOM_SPEED),
      );
      scheduleOnRN(setZoom, next);
    },
  });

  const startVideo = async () => {
    if (!camera.current) return;
    const startedAt = new Date();
    setElapsedMs(0);
    setRecording(true);
    haptic.start();
    try {
      const result = await camera.current.recordAsync({
        maxDuration: MAX_VIDEO_SECONDS,
      });
      setRecording(false);
      haptic.stop();
      const durationMs = Date.now() - startedAt.getTime();
      // Stopped by the limit, not by the person: tell them, so they don't
      // keep filming thinking it still records.
      if (durationMs >= MAX_VIDEO_SECONDS * 1000 - 500) {
        haptic.warning();
        setNotice("limit");
      }
      if (result?.uri) {
        await save({
          uri: result.uri,
          kind: "video",
          capturedAt: startedAt,
          durationMs,
          hasAudio: hasMicrophone,
        });
      } else if (closeAfterSave.current) {
        onClose(incidentId.current);
      }
    } catch (error) {
      setRecording(false);
      Sentry.captureException(error, { tags: { feature: "record" } });
      haptic.failed();
      setNotice("failed");
    }
  };

  const takePhoto = async () => {
    if (!camera.current) return;
    const capturedAt = new Date();
    haptic.start();
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.9 });
      await save({
        uri: picture.uri,
        kind: "photo",
        capturedAt,
        width: picture.width,
        height: picture.height,
      });
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "record" } });
      haptic.failed();
      setNotice("failed");
    }
  };

  const onShutter = () => {
    if (!ready || saving || gallery.busy) return;
    if (mode === "photo") void takePhoto();
    else if (recording) camera.current?.stopRecording();
    else void startVideo();
  };

  const close = () => {
    // Stop first so the clip in progress is kept; close once it's saved.
    if (recording) {
      closeAfterSave.current = true;
      camera.current?.stopRecording();
    } else if (!saving) {
      onClose(incidentId.current);
    } else {
      closeAfterSave.current = true;
    }
  };


  return (
    <View className="flex-1" style={{ backgroundColor: palette.camera }}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        mode={mode === "video" ? "video" : "picture"}
        facing={facing}
        videoQuality="720p"
        // Stabilization crops the frame when recording starts (iOS turns it
        // on at that moment), so the view jumped closer and shifted. Evidence
        // must record exactly what the viewfinder shows.
        videoStabilizationMode="off"
        mute={!hasMicrophone}
        zoom={zoom}
        enableTorch={mode === "video" && light}
        flash={mode === "photo" && light ? "on" : "off"}
        onCameraReady={() => setReady(true)}
      />
      {/* Catches the pinch; buttons drawn after it stay tappable. */}
      <GestureDetector gesture={pinch}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

      <CameraChrome
        mode={mode}
        recording={recording}
        elapsedMs={elapsedMs}
        ending={ending}
        hasMicrophone={hasMicrophone}
        light={light}
        lowStorage={lowStorage}
        saving={saving}
        notice={notice}
        zoomed={zoom > 0.01}
        shutterDisabled={!ready || saving || gallery.busy}
        tipsOpen={tipsOpen}
        flipDisabled={recording}
        leading={
          lastCapture ? (
            <LastCapture
              capture={lastCapture}
              count={savedCount}
              disabled={recording}
              onPress={close}
            />
          ) : (
            <View className="w-[60px] items-center">
              <Pulse active={gallery.busy}>
                <RoundButton
                  icon={{ ios: "photo.on.rectangle", android: "photo_library" }}
                  label={t("import.button")}
                  hint={t("import.hint")}
                  busy={gallery.busy}
                  disabled={recording || saving}
                  onPress={() => void gallery.start()}
                />
              </Pulse>
            </View>
          )
        }
        onClose={close}
        onToggleLight={() => setLight((on) => !on)}
        onOpenTips={() => setTipsOpen(true)}
        onCloseTips={() => setTipsOpen(false)}
        onResetZoom={() => setZoom(0)}
        onSelectMode={setMode}
        onShutter={onShutter}
        onFlip={() => {
          setZoom(0);
          setFacing((current) => (current === "back" ? "front" : "back"));
        }}
      />
    </View>
  );
}
