import { View } from "react-native";

import { usePalette } from "@/theme/use-palette";

const BAR_WIDTH = 3;
const MIN_HEIGHT = 3;

/**
 * Audio levels as bars. `progress` (0–1) colours the played part. Always
 * drawn left to right (time runs that way in every language).
 */
export function Waveform({
  levels,
  progress = 1,
  height = 28,
}: {
  levels: number[];
  progress?: number;
  height?: number;
}) {
  const { palette } = usePalette();
  const playedUntil = Math.round(progress * levels.length);

  return (
    <View
      className="flex-1 flex-row items-center justify-between"
      style={{ height, direction: "ltr" }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {levels.map((level, i) => (
        <View
          key={i}
          style={{
            width: BAR_WIDTH,
            borderRadius: BAR_WIDTH,
            height: Math.max(MIN_HEIGHT, level * height),
            backgroundColor:
              i < playedUntil ? palette.electric : palette.control,
          }}
        />
      ))}
    </View>
  );
}

/** Reduces raw samples to `count` bars (peak per bucket), keeping the shape. */
export function downsample(samples: number[], count: number): number[] {
  if (samples.length === 0) return [];
  if (samples.length <= count) return samples;
  const out: number[] = [];
  const step = samples.length / count;
  for (let i = 0; i < count; i++) {
    let peak = 0;
    const end = Math.min(samples.length, Math.floor((i + 1) * step));
    for (let j = Math.floor(i * step); j < end; j++) {
      peak = Math.max(peak, samples[j]);
    }
    out.push(Math.round(peak * 100) / 100);
  }
  return out;
}

/** Metering is in dBFS (−160 silence … 0 loudest); map speech range to 0–1. */
export function levelFromDecibels(db: number | undefined) {
  if (db == null || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db + 55) / 55));
}
