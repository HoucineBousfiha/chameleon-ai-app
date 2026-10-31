import { useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect } from "react";
import { AppState, View } from "react-native";

import { CameraCapture } from "@/components/record/camera-capture";
import { parseRecordMode } from "@/lib/fast-access/links";
import { grantFreshIncident } from "@/lib/security/evidence-lock";
import { askForDisclaimer } from "@/lib/launch/disclaimer-gate";
import { getLaunchFlow } from "@/lib/launch/launch-flow";
import { CameraPermissionPrompt } from "@/components/record/camera-permission-prompt";
import { useIntro } from "@/components/splash/intro";
import { usePalette } from "@/theme/use-palette";
import { goBack } from "@/lib/navigation";
import { preferences } from "@/lib/storage";

// The last known answers, read synchronously: the camera can mount on the
// first frame instead of after the permission round trip. The hooks' real
// answers take over a moment later (and a revoked access shows the prompt).
const KNOWN = {
  camera: "permissions.camera.granted",
  microphone: "permissions.microphone.granted",
} as const;
const known = (key: string) => preferences.get(key) === "1";

// Record an incident: full-screen camera, opened from Home's Record button,
// or from outside the app in a given mode (`?mode=photo`, see
// src/lib/fast-access/links.ts).
// Camera access is required; the microphone is optional (videos without it
// are recorded silently and marked as such).
export default function RecordScreen() {
  const { palette } = usePalette();
  const [camera, requestCamera, getCamera] = useCameraPermissions();
  const [microphone, requestMicrophone, getMicrophone] =
    useMicrophonePermissions();

  // Opened by a shortcut at launch, the camera ends the splash as soon as it
  // draws (src/lib/fast-access/launch.ts). Already hidden otherwise (no-op).
  const { captureReady } = useIntro();
  useEffect(() => captureReady(), [captureReady]);

  useEffect(() => {
    if (camera) preferences.set(KNOWN.camera, camera.granted ? "1" : "0");
  }, [camera]);
  useEffect(() => {
    if (microphone) {
      preferences.set(KNOWN.microphone, microphone.granted ? "1" : "0");
    }
  }, [microphone]);
  const cameraGranted = camera ? camera.granted : known(KNOWN.camera);
  const microphoneGranted = microphone
    ? microphone.granted
    : known(KNOWN.microphone);

  // Coming back from Settings: pick up a permission changed there.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void getCamera();
        void getMicrophone();
      }
    });
    return () => sub.remove();
  }, [getCamera, getMicrophone]);

  // Camera already allowed (e.g. earlier), microphone never asked: ask once.
  useEffect(() => {
    if (camera?.granted && microphone?.status === "undetermined") {
      void requestMicrophone();
    }
  }, [camera?.granted, microphone?.status, requestMicrophone]);

  // From an incident's details ("Add more"): add to it, then go back to it.
  // From Home: a new incident; once something is saved, continue to its
  // details so the person can add a voice note, type and place.
  const { incidentId, mode } = useLocalSearchParams<{
    incidentId?: string;
    mode?: string;
  }>();
  // Opened by a link at launch, the camera is the only screen: close to Home.
  const close = goBack;
  // Opened from a shortcut before onboarding was finished: the disclaimer
  // is accepted before the first capture is saved.
  const beforeSave = useCallback(
    async () => getLaunchFlow() === "home" || askForDisclaimer("capture"),
    [],
  );
  const finish = (savedIncidentId: string | null) => {
    if (incidentId || !savedIncidentId) close();
    else {
      // The person just recorded it: they may open this one incident.
      grantFreshIncident(savedIncidentId);
      router.replace(`/incident/${savedIncidentId}`);
    }
  };

  if (!camera && !cameraGranted) {
    return (
      <View className="flex-1" style={{ backgroundColor: palette.camera }} />
    );
  }

  if (camera && !camera.granted) {
    return (
      <CameraPermissionPrompt
        permission={camera}
        onClose={close}
        onAllow={async () => {
          const result = await requestCamera();
          if (
            result.granted &&
            microphone?.canAskAgain &&
            !microphone.granted
          ) {
            await requestMicrophone();
          }
        }}
      />
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <CameraCapture
        hasMicrophone={microphoneGranted}
        initialMode={parseRecordMode(mode) ?? "video"}
        incidentId={incidentId ?? null}
        beforeSave={beforeSave}
        onClose={finish}
      />
    </>
  );
}
