// Fast access from outside the app: app icon quick actions, home screen and
// Lock Screen widgets, iOS controls and Android Quick Settings tiles all open
// one of two links (the native code in targets/widgets and
// modules/fast-access builds the same URLs):
//
//   chameleonaiapp://record?mode=video|photo&source=<source>
//   chameleonaiapp://call?id=<entry id>|first&source=<source>
//
// A call link names an entry of the person's own list, never a number, so a
// link from anywhere else can't make the app dial something they didn't add.
// No React Native imports: the event catalog (server bundle) uses this file.

export const FAST_ACCESS_SOURCES = [
  "quick-action",
  "widget",
  "lock-screen",
  "control",
  "tile",
] as const;
export type FastAccessSource = (typeof FAST_ACCESS_SOURCES)[number];

export const FAST_ACCESS_ACTIONS = [
  "record-video",
  "record-photo",
  "call",
] as const;
export type FastAccessAction = (typeof FAST_ACCESS_ACTIONS)[number];

export const RECORD_MODES = ["video", "photo"] as const;
export type RecordMode = (typeof RECORD_MODES)[number];

/** `id` of a call link that means "the first number of the strip". */
export const FIRST_ENTRY_ID = "first";

export function parseSource(value: unknown): FastAccessSource | null {
  return FAST_ACCESS_SOURCES.includes(value as FastAccessSource)
    ? (value as FastAccessSource)
    : null;
}

export function parseRecordMode(value: unknown): RecordMode | null {
  return RECORD_MODES.includes(value as RecordMode)
    ? (value as RecordMode)
    : null;
}
