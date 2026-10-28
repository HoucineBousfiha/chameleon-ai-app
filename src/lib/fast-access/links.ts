// Fast access from outside the app. Home screen and Lock Screen widgets and
// Android Quick Settings tiles open one of two links (the native code in
// targets/widgets and modules/fast-access builds the same URLs):
//
//   chameleonaiapp://record?mode=video|photo&source=<source>
//   chameleonaiapp://call?id=<entry id>|first&source=<source>
//
// App icon quick actions and iOS controls name an action instead
// (src/lib/fast-access/launch.ts), which opens the same routes (`hrefFor`).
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

export function isFastAccessAction(value: unknown): value is FastAccessAction {
  return FAST_ACCESS_ACTIONS.includes(value as FastAccessAction);
}

/** A fast-access link, read: what to do, from where, and the route to open. */
export type ParsedLink = {
  action: FastAccessAction;
  /** Null for a link that doesn't come from a fast-access entry point. */
  source: FastAccessSource | null;
  href: string;
};

/**
 * Reads `chameleonaiapp://record?…` or `/call?…` (links arrive in either
 * form). Null for any other link, which the app handles as usual.
 */
export function parseFastAccessLink(path: string): ParsedLink | null {
  const url = new URL(path, "chameleonaiapp://app");
  // "chameleonaiapp://record" puts the route in the host; "/record" in the path.
  const route =
    url.host && url.host !== "app"
      ? `/${url.host}${url.pathname}`
      : url.pathname;
  const source = parseSource(url.searchParams.get("source"));
  if (route === "/record") {
    const mode = parseRecordMode(url.searchParams.get("mode")) ?? "video";
    return {
      action: mode === "photo" ? "record-photo" : "record-video",
      source,
      href: recordHref(mode, source !== null),
    };
  }
  if (route === "/call") {
    const id = url.searchParams.get("id") || FIRST_ENTRY_ID;
    return { action: "call", source, href: callHref(id) };
  }
  return null;
}

/**
 * `instant`: shown without the slide-up animation. Every shortcut sets it:
 * the camera must be there the moment the app is.
 */
export function recordHref(mode: RecordMode, instant: boolean) {
  return `/record?mode=${mode}${instant ? "&instant=1" : ""}`;
}

export function callHref(id: string = FIRST_ENTRY_ID) {
  return `/call?id=${encodeURIComponent(id)}`;
}

/** Where a fast-access action opens, from inside the app. */
export function hrefFor(action: FastAccessAction) {
  if (action === "call") return callHref();
  return recordHref(action === "record-photo" ? "photo" : "video", true);
}
