import { useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, View } from "react-native";

import { CameraCapture } from "@/components/record/camera-capture";
import { parseRecordMode } from "@/lib/fast-access/links";
import { grantFreshIncident } from "@/lib/security/evidence-lock";
import { CameraPermissionPrompt } from "@/components/record/camera-permission-prompt";
import { useIntro } from "@/components/splash/intro";
import { usePalette } from "@/theme/use-palette";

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

  // Opened by a link at launch, there's no Home to end the splash: hide it
  // now rather than after its timeout. Already hidden otherwise (no-op).
  const { surfaceReady } = useIntro();
  useEffect(() => surfaceReady(), [surfaceReady]);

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
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  const finish = (savedIncidentId: string | null) => {
    if (incidentId || !savedIncidentId) close();
    else {
      // The person just recorded it: they may open this one incident.
      grantFreshIncident(savedIncidentId);
      router.replace(`/incident/${savedIncidentId}`);
    }
  };

  if (!camera) {
    return (
      <View className="flex-1" style={{ backgroundColor: palette.camera }} />
    );
  }

  if (!camera.granted) {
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
        hasMicrophone={!!microphone?.granted}
        initialMode={parseRecordMode(mode) ?? "video"}
        incidentId={incidentId ?? null}
        onClose={finish}
      />
    </>
  );
}
