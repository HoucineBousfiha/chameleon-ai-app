import { createVideoPlayer, type VideoThumbnail } from "expo-video";
import { useEffect, useState } from "react";

// A still frame for a local video, generated natively once per file and
// moment, and kept in memory for the app's lifetime (evidence files never
// change). By default a frame just after the start; the report asks for the
// frame at a key moment.

const cache = new Map<string, Promise<VideoThumbnail | null>>();

function generate(
  uri: string,
  atSeconds: number,
): Promise<VideoThumbnail | null> {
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
        player.generateThumbnailsAsync(atSeconds).then(
          (frames) => done(frames[0] ?? null),
          () => done(null),
        );
      } else if (status === "error") {
        done(null);
      }
    });
  });
}

/** The frame at `atSeconds`, outside React (e.g. for the PDF export). */
export function videoFrame(
  uri: string,
  atSeconds = 0.3,
): Promise<VideoThumbnail | null> {
  const key = `${uri}@${atSeconds}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = generate(uri, atSeconds);
    cache.set(key, pending);
  }
  return pending;
}

export function useVideoThumbnail(uri: string | null, atSeconds = 0.3) {
  const [thumbnail, setThumbnail] = useState<VideoThumbnail | null>(null);

  useEffect(() => {
    if (!uri) return;
    let alive = true;
    videoFrame(uri, atSeconds).then((frame) => alive && setThumbnail(frame));
    return () => {
      alive = false;
    };
  }, [uri, atSeconds]);

  return uri ? thumbnail : null;
}
