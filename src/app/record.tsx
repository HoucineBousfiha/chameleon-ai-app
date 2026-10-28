import { useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, View } from "react-native";

import { CameraCapture } from "@/components/record/camera-capture";
import { grantFreshIncident } from "@/lib/security/evidence-lock";
import { CameraPermissionPrompt } from "@/components/record/camera-permission-prompt";
import { usePalette } from "@/theme/use-palette";

// Record an incident: full-screen camera, opened from Home's Record button.
// Camera access is required; the microphone is optional (videos without it
// are recorded silently and marked as such).
export default function RecordScreen() {
  const { palette } = usePalette();
  const [camera, requestCamera, getCamera] = useCameraPermissions();
  const [microphone, requestMicrophone, getMicrophone] =
    useMicrophonePermissions();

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
  const { incidentId } = useLocalSearchParams<{ incidentId?: string }>();
  const close = () => router.back();
  const finish = (savedIncidentId: string | null) => {
    if (incidentId || !savedIncidentId) router.back();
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
        incidentId={incidentId ?? null}
        onClose={finish}
      />
    </>
  );
}
