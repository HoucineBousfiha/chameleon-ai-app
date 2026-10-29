import { createVideoPlayer } from "expo-video";

// Duration, size and sound of a local video file, read natively once it can
// play. Used for videos that didn't come from our camera (dev upload), where
// these aren't known in advance. Unknown values stay null.

export type VideoMetadata = {
  durationMs: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean | null;
};

const TIMEOUT_MS = 8000;

export function readVideoMetadata(uri: string): Promise<VideoMetadata> {
  const unknown: VideoMetadata = {
    durationMs: null,
    width: null,
    height: null,
    hasAudio: null,
  };
  return new Promise((resolve) => {
    const player = createVideoPlayer({ uri });
    let settled = false;
    const done = (metadata: VideoMetadata) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      subscription.remove();
      player.release();
      resolve(metadata);
    };
    // Never keep a player alive for a file that doesn't load.
    const timeout = setTimeout(() => done(unknown), TIMEOUT_MS);
    const subscription = player.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay") {
        const size =
          player.videoTrack?.size ?? player.availableVideoTracks[0]?.size;
        done({
          durationMs:
            Number.isFinite(player.duration) && player.duration > 0
              ? Math.round(player.duration * 1000)
              : null,
          width: size?.width || null,
          height: size?.height || null,
          // No track listed may just mean not loaded yet: unknown, never
          // "silent" (that would make the analysis ignore its sound).
          hasAudio: player.availableAudioTracks.length > 0 ? true : null,
        });
      } else if (status === "error") {
        done(unknown);
      }
    });
  });
}
