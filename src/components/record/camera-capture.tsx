import { CameraView, type CameraType } from "expo-camera";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { AppText } from "@/components/ui/app-text";
import { trackCaptureSaved } from "@/lib/events/incidents";
import { saveCapture, type Capture } from "@/lib/incidents/repository";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";

type Mode = "video" | "photo";

// Free plan (PLAN.md): 60 s clips. Pro (5 min) comes with RevenueCat.
const MAX_VIDEO_SECONDS = 60;
const TOAST_MS = 1600;

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * The record screen's camera (design/record-screen.png). Every capture is
 * saved as evidence right away; the first one creates the incident draft and
 * the next ones join it, until the screen closes.
 */
export function CameraCapture({
  hasMicrophone,
  incidentId: existingIncidentId,
  onClose,
}: {
  hasMicrophone: boolean;
  /** Add to this incident instead of starting a new one. */
  incidentId: string | null;
  /** The session's incident, or null when nothing was saved. */
  onClose: (incidentId: string | null) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const camera = useRef<CameraView>(null);

  const [mode, setMode] = useState<Mode>("video");
  const [facing, setFacing] = useState<CameraType>("back");
  const [light, setLight] = useState(false);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [toast, setToast] = useState<"saved" | "failed" | null>(null);

  // The session's incident: null until the first capture is saved.
  const incidentId = useRef<string | null>(existingIncidentId);
  const closeAfterSave = useRef(false);

  const save = useCallback(
    async (capture: Capture) => {
      setSaving(true);
      try {
        const saved = await saveCapture(incidentId.current, capture);
        incidentId.current = saved.incidentId;
        setSavedCount((count) => count + 1);
        trackCaptureSaved(capture, saved);
        setToast("saved");
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "record" } });
        setToast("failed");
      } finally {
        setSaving(false);
        if (closeAfterSave.current) onClose(incidentId.current);
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  // Recording timer.
  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
    return () => clearInterval(id);
  }, [recording]);

  // Leaving the app ends the clip (it is still saved).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" && recording) camera.current?.stopRecording();
    });
    return () => sub.remove();
  }, [recording]);

  const startVideo = async () => {
    if (!camera.current) return;
    const startedAt = new Date();
    setElapsedMs(0);
    setRecording(true);
    try {
      const result = await camera.current.recordAsync({
        maxDuration: MAX_VIDEO_SECONDS,
      });
      setRecording(false);
      if (result?.uri) {
        await save({
          uri: result.uri,
          kind: "video",
          capturedAt: startedAt,
          durationMs: Date.now() - startedAt.getTime(),
          hasAudio: hasMicrophone,
        });
      } else if (closeAfterSave.current) {
        onClose(incidentId.current);
      }
    } catch (error) {
      setRecording(false);
      Sentry.captureException(error, { tags: { feature: "record" } });
      setToast("failed");
    }
  };

  const takePhoto = async () => {
    if (!camera.current) return;
    const capturedAt = new Date();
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
      setToast("failed");
    }
  };

  const onShutter = () => {
    if (!ready || saving) return;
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

  const shutterLabel =
    mode === "photo"
      ? t("record.takePhoto")
      : recording
        ? t("record.stopRecording")
        : t("record.startRecording");

  return (
    <View className="flex-1" style={{ backgroundColor: palette.camera }}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        mode={mode === "video" ? "video" : "picture"}
        facing={facing}
        videoQuality="720p"
        mute={!hasMicrophone}
        enableTorch={mode === "video" && light}
        flash={mode === "photo" && light ? "on" : "off"}
        onCameraReady={() => setReady(true)}
      />

      {/* Top: close · timer or status · done */}
      <View
        className="flex-row items-center px-4"
        style={{ paddingTop: insets.top + 8 }}
      >
        <RoundButton
          icon={{ ios: "xmark", android: "close" }}
          label={t("record.close")}
          onPress={close}
        />
        <View className="flex-1 items-center">
          {recording ? (
            <View
              accessible
              accessibilityLabel={t("record.elapsed", {
                time: formatElapsed(elapsedMs),
              })}
              className="flex-row items-center gap-2 rounded-full bg-scrim px-3.5 py-1.5"
            >
              <View className="h-2.5 w-2.5 rounded-full bg-danger" />
              <AppText
                weight="semibold"
                script="latin"
                className="text-[15px] text-on-electric"
              >
                {formatElapsed(elapsedMs)}
              </AppText>
            </View>
          ) : mode === "video" && !hasMicrophone ? (
            <View className="flex-row items-center gap-1.5 rounded-full bg-scrim px-3 py-1.5">
              <SymbolView
                name={{ ios: "mic.slash.fill", android: "mic_off" }}
                size={13}
                tintColor={palette.onElectric}
              />
              <AppText className="text-[13px] text-on-electric">
                {t("record.noSound")}
              </AppText>
            </View>
          ) : null}
        </View>
        {savedCount > 0 && !recording ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("record.done")}, ${savedCount}`}
            onPress={close}
            className="h-11 flex-row items-center gap-1.5 rounded-full bg-electric px-4 active:opacity-80"
          >
            <SymbolView
              name={{ ios: "checkmark", android: "check" }}
              size={15}
              tintColor={palette.onElectric}
            />
            <AppText weight="semibold" className="text-[15px] text-on-electric">
              {`${t("record.done")} · ${savedCount}`}
            </AppText>
          </Pressable>
        ) : (
          <View className="w-11" />
        )}
      </View>

      {/* Saving / saved / failed feedback */}
      <View className="mt-3 items-center" pointerEvents="none">
        {saving || toast ? (
          <View
            accessibilityLiveRegion="polite"
            className="rounded-full bg-scrim px-4 py-2"
          >
            <AppText weight="semibold" className="text-[14px] text-on-electric">
              {saving
                ? t("record.saving")
                : toast === "saved"
                  ? t("record.saved")
                  : t("record.saveFailed")}
            </AppText>
          </View>
        ) : null}
      </View>

      <View className="flex-1" />

      {/* Bottom: mode · controls · emergency numbers */}
      <View
        className="px-4"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <View className="mb-4 flex-row self-center rounded-full bg-scrim p-1">
          {(["video", "photo"] as const).map((option) => {
            const selected = option === mode;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: recording }}
                disabled={recording}
                onPress={() => setMode(option)}
                className={`rounded-full px-5 py-1.5 ${
                  selected ? "bg-electric" : ""
                }`}
              >
                <AppText
                  weight="semibold"
                  className="text-[15px] text-on-electric"
                >
                  {t(
                    option === "video"
                      ? "record.modeVideo"
                      : "record.modePhoto",
                  )}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View className="mb-5 flex-row items-center justify-between px-6">
          <RoundButton
            icon={{ ios: "camera.rotate", android: "cameraswitch" }}
            label={t("record.flipCamera")}
            // Flipping during a recording would end it.
            disabled={recording}
            onPress={() =>
              setFacing((current) => (current === "back" ? "front" : "back"))
            }
          />
          <Shutter
            mode={mode}
            recording={recording}
            disabled={!ready || saving}
            label={shutterLabel}
            onPress={onShutter}
          />
          <RoundButton
            icon={
              light
                ? { ios: "bolt.fill", android: "flash_on" }
                : { ios: "bolt.slash.fill", android: "flash_off" }
            }
            label={light ? t("record.lightOff") : t("record.lightOn")}
            onPress={() => setLight((on) => !on)}
          />
        </View>

        <EmergencyStrip screen="record" />
      </View>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full bg-scrim active:opacity-70"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <SymbolView name={icon} size={20} tintColor={palette.onElectric} />
    </Pressable>
  );
}

function Shutter({
  mode,
  recording,
  disabled,
  label,
  onPress,
}: {
  mode: Mode;
  recording: boolean;
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-on-electric active:opacity-80"
      style={disabled ? { opacity: 0.5 } : undefined}
    >
      {mode === "photo" ? (
        <View className="h-[62px] w-[62px] rounded-full bg-on-electric" />
      ) : recording ? (
        <View className="h-[30px] w-[30px] rounded-[8px] bg-danger" />
      ) : (
        <View className="h-[62px] w-[62px] rounded-full bg-danger" />
      )}
    </Pressable>
  );
}
