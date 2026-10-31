// When a photo from the library was taken, from its EXIF tags (as
// expo-image-picker returns them). No React Native imports (tested in Node).

/** Dates before this are a camera without a clock, not a real date. */
const EARLIEST = Date.UTC(2000, 0, 1);

export const plausibleDate = (date: Date, now = Date.now()) =>
  !Number.isNaN(date.getTime()) &&
  date.getTime() >= EARLIEST &&
  // A little ahead is a clock off by a few minutes, not the future.
  date.getTime() <= now + 24 * 60 * 60 * 1000;

/**
 * EXIF "2026:10:30 14:22:05", with its offset ("+01:00") when the camera
 * wrote one. Without an offset it's the camera's local time: read as this
 * device's time zone, the best guess for a photo taken nearby.
 */
export function exifDate(
  exif: Record<string, unknown> | null | undefined,
  now = Date.now(),
): Date | null {
  if (!exif) return null;
  // Android lists the tags flat; iOS groups them ("{Exif}", "{TIFF}").
  const groups = [exif, exif["{Exif}"], exif["{TIFF}"]].filter(
    (g): g is Record<string, unknown> => typeof g === "object" && g !== null,
  );
  for (const group of groups) {
    const raw =
      group.DateTimeOriginal ?? group.DateTimeDigitized ?? group.DateTime;
    if (typeof raw !== "string") continue;
    const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(
      raw.trim(),
    );
    if (!m) continue;
    const [, y, mo, d, h, mi, s] = m;
    const offset = group.OffsetTimeOriginal ?? group.OffsetTime;
    const date =
      typeof offset === "string" && /^[+-]\d{2}:\d{2}$/.test(offset)
        ? new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${offset}`)
        : new Date(+y, +mo - 1, +d, +h, +mi, +s);
    if (plausibleDate(date, now)) return date;
  }
  return null;
}
