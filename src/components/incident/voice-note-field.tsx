import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from "expo-audio";
import { useNavigation, usePreventRemove } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AppState, Linking, Pressable, View } from "react-native";

import {
  downsample,
  levelFromDecibels,
  Waveform,
} from "@/components/incident/waveform";
import { AppText } from "@/components/ui/app-text";
import {
  trackCaptureSaved,
  trackEvidenceDeleted,
} from "@/lib/events/incidents";
import { VOICE_NOTE_MAX_SECONDS } from "@/lib/incidents/model";
import { formatDuration } from "@/lib/incidents/presentation";
import {
  deleteEvidence,
  saveCapture,
  type Capture,
  type Evidence,
} from "@/lib/incidents/repository";
import { useEvidenceFile } from "@/lib/vault/vault";
import { withEvidenceTask } from "@/lib/security/evidence-lock";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

const BARS = 48;
const SAMPLE_MS = 100;
const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};

type Phase = "idle" | "recording" | "saving";

/**
 * Audio session for listening to evidence. Every field is set on purpose:
 * expo-audio resets any field left out to its default, and the default
 * (`playsInSilentMode: false`) lets the ring/silent switch (iOS) or silent
 * and vibrate modes (Android) mute playback.
 */
function setPlaybackAudioMode() {
  return setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
    interruptionMode: "doNotMix",
    shouldPlayInBackground: false,
  });
}

/**
 * Record, play back and delete the incident's voice note (design: "Add a
 * voice note"). A recording is never lost: leaving the screen or the app
 * mid-recording stops it and saves it first.
 */
export function VoiceNoteField({
  incidentId,
  voiceNote,
}: {
  incidentId: string;
  voiceNote: Evidence | null;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const navigation = useNavigation();
  const recorder = useAudioRecorder(RECORDING_OPTIONS);

  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>([]);
  const samples = useRef<number[]>([]);
  const startedAt = useRef<Date | null>(null);
  const finishing = useRef<Promise<void> | null>(null);

  const finish = useCallback((): Promise<void> => {
    // One stop-and-save at a time, whoever asks (button, timer, leaving).
    // Relocking waits for this save (withEvidenceTask), so it is never cut off.
    finishing.current ??= withEvidenceTask(async () => {
      const began = startedAt.current;
      setPhase("saving");
      try {
        try {
          await recorder.stop();
        } catch {
          // Already stopped by the native time limit: the file is complete.
        }
        // Back to playback (speaker, audible in silent mode).
        await setPlaybackAudioMode();
        const uri = recorder.uri;
        if (!uri || !began) return;
        const capture: Capture = {
          uri,
          kind: "voice",
          capturedAt: began,
          durationMs: Date.now() - began.getTime(),
          waveform: downsample(samples.current, BARS),
        };
        const saved = await saveCapture(incidentId, capture);
        trackCaptureSaved(capture, saved);
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "voice-note" } });
        showToast(t("details.voice.saveFailed"), "error");
      } finally {
        startedAt.current = null;
        finishing.current = null;
        setPhase("idle");
      }
    });
    return finishing.current;
  }, [incidentId, recorder, t]);

  // Sample the level and the clock while recording; stop at the limit.
  useEffect(() => {
    if (phase !== "recording") return;
    const id = setInterval(() => {
      const began = startedAt.current;
      if (!began) return;
      const elapsed = Date.now() - began.getTime();
      samples.current.push(levelFromDecibels(recorder.getStatus().metering));
      setElapsedMs(elapsed);
      setLiveLevels(samples.current.slice(-BARS));
      if (elapsed >= VOICE_NOTE_MAX_SECONDS * 1000) void finish();
    }, SAMPLE_MS);
    return () => clearInterval(id);
  }, [phase, recorder, finish]);

  // Leaving the app ends and saves the recording.
  useEffect(() => {
    if (phase !== "recording") return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") void finish();
    });
    return () => sub.remove();
  }, [phase, finish]);

  // Leaving the screen: save first, then continue the navigation.
  usePreventRemove(phase !== "idle", ({ data }) => {
    void finish().then(() => navigation.dispatch(data.action));
  });

  const start = async () => {
    let permission = await getRecordingPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await requestRecordingPermissionsAsync();
    }
    if (!permission.granted) {
      if (!permission.canAskAgain) {
        Alert.alert(
          t("details.voice.permissionTitle"),
          t("details.voice.permissionBody"),
          [
            { text: t("common.cancel"), style: "cancel" },
            {
              text: t("common.openSettings"),
              onPress: () => Linking.openSettings(),
            },
          ],
        );
      }
      return;
    }
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      samples.current = [];
      setLiveLevels([]);
      setElapsedMs(0);
      startedAt.current = new Date();
      recorder.record({ forDuration: VOICE_NOTE_MAX_SECONDS });
      setPhase("recording");
    } catch (error) {
      startedAt.current = null;
      Sentry.captureException(error, { tags: { feature: "voice-note" } });
      showToast(t("details.voice.saveFailed"), "error");
    }
  };

  const remove = () => {
    if (!voiceNote) return;
    Alert.alert(t("details.voice.removeTitle"), t("details.voice.removeBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            const removed = await deleteEvidence(voiceNote.id);
            if (removed) {
              trackEvidenceDeleted(incidentId, voiceNote.id, "voice");
              showToast(t("toast.voiceDeleted"));
            }
          } catch (error) {
            Sentry.captureException(error, { tags: { feature: "voice-note" } });
          }
        },
      },
    ]);
  };

  if (phase !== "idle") {
    return (
      <Card>
        <RoundIcon
          icon={{ ios: "stop.fill", android: "stop" }}
          label={t("details.voice.stop")}
          tone="danger"
          disabled={phase === "saving"}
          onPress={() => void finish()}
        />
        <View
          className="flex-1"
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={t("details.voice.recording", {
            time: formatDuration(elapsedMs),
          })}
        >
          <Waveform levels={liveLevels} />
        </View>
        <Duration ms={elapsedMs} />
      </Card>
    );
  }

  if (voiceNote) {
    return (
      <VoicePlayback
        voiceNote={voiceNote}
        onRemove={remove}
        removeLabel={t("details.voice.remove")}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("details.voice.record")}
      accessibilityHint={t("details.voice.hint")}
      onPress={() => void start()}
      className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
    >
      <View className="h-11 w-11 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <SymbolView
          name={{ ios: "mic.fill", android: "mic" }}
          size={20}
          tintColor={palette.electric}
        />
      </View>
      <View className="flex-1">
        <AppText
          weight="semibold"
          className="text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t("details.voice.record")}
        </AppText>
        <AppText
          className="mt-0.5 text-[13px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("details.voice.hint")}
        </AppText>
      </View>
    </Pressable>
  );
}

function VoicePlayback({
  voiceNote,
  onRemove,
  removeLabel,
}: {
  voiceNote: Evidence;
  onRemove: () => void;
  removeLabel: string;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  // Stored encrypted: played from this session's readable copy.
  const { uri } = useEvidenceFile(voiceNote);
  const player = useAudioPlayer(uri ? { uri } : null);
  const status = useAudioPlayerStatus(player);

  const totalMs =
    voiceNote.durationMs ?? Math.round((status.duration || 0) * 1000);
  const progress =
    status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  const toggle = async () => {
    if (!uri) return;
    if (status.playing) {
      player.pause();
      return;
    }
    try {
      // Set every time: the camera or a recording may have changed it.
      await setPlaybackAudioMode();
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "voice-note" } });
    }
    if (status.didJustFinish || progress >= 1) await player.seekTo(0);
    player.play();
  };

  return (
    <Card>
      <RoundIcon
        icon={
          status.playing
            ? { ios: "pause.fill", android: "pause" }
            : { ios: "play.fill", android: "play_arrow" }
        }
        label={
          status.playing ? t("details.voice.pause") : t("details.voice.play")
        }
        tone="primary"
        onPress={() => void toggle()}
      />
      <Waveform
        levels={voiceNote.waveform ?? []}
        progress={status.playing || progress > 0 ? progress : 1}
      />
      <Duration
        ms={
          status.playing
            ? Math.max(0, totalMs - status.currentTime * 1000)
            : totalMs
        }
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        hitSlop={8}
        onPress={onRemove}
        className="h-9 w-9 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
      >
        <SymbolView
          name={{ ios: "trash", android: "delete" }}
          size={18}
          tintColor={palette.muted}
        />
      </Pressable>
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
      {children}
    </View>
  );
}

function Duration({ ms }: { ms: number }) {
  return (
    <AppText
      weight="semibold"
      script="latin"
      className="w-12 text-[14px] text-ink dark:text-ink-dark"
      style={{ textAlign: "right", fontVariant: ["tabular-nums"] }}
    >
      {formatDuration(ms)}
    </AppText>
  );
}

function RoundIcon({
  icon,
  label,
  tone,
  onPress,
  disabled,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  tone: "primary" | "danger";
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
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-full active:opacity-80 ${
        tone === "danger"
          ? "bg-danger dark:bg-danger-dark"
          : "bg-electric dark:bg-electric-dark"
      }`}
      style={disabled ? { opacity: 0.5 } : undefined}
    >
      <SymbolView name={icon} size={18} tintColor={palette.onElectric} />
    </Pressable>
  );
}
