import { createVideoPlayer, type VideoThumbnail } from "expo-video";
import { useEffect, useState } from "react";

// A still frame for a local video, generated natively once per file and kept
// in memory for the app's lifetime (evidence files never change).

const cache = new Map<string, Promise<VideoThumbnail | null>>();

function generate(uri: string): Promise<VideoThumbnail | null> {
  return new Promise((resolve) => {
    const player = createVideoPlayer({ uri });
    let settled = false;
    const done = (thumbnail: VideoThumbnail | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      subscription.remove();
      player.release();
      resolve(thumbnail);
    };
    // Never keep a player alive for a file that doesn't load.
    const timeout = setTimeout(() => done(null), 8000);
    const subscription = player.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay") {
        // A frame just after the start: the very first one is often black.
        player.generateThumbnailsAsync(0.3).then(
          (frames) => done(frames[0] ?? null),
          () => done(null),
        );
      } else if (status === "error") {
        done(null);
      }
    });
  });
}

export function useVideoThumbnail(uri: string | null) {
  const [thumbnail, setThumbnail] = useState<VideoThumbnail | null>(null);

  useEffect(() => {
    if (!uri) return;
    let alive = true;
    let pending = cache.get(uri);
    if (!pending) {
      pending = generate(uri);
      cache.set(uri, pending);
    }
    pending.then((frame) => alive && setThumbnail(frame));
    return () => {
      alive = false;
    };
  }, [uri]);

  return uri ? thumbnail : null;
}
