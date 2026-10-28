import { track } from "@/lib/events/track";
import {
  FIRST_ENTRY_ID,
  parseRecordMode,
  parseSource,
} from "@/lib/fast-access/links";

// Every link that opens the app passes through here, at launch and while it
// runs. Fast-access links (src/lib/fast-access/links.ts) are tracked once and
// cleaned up; anything else (sign-in redirects...) goes through untouched.
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const url = new URL(path, "chameleonaiapp://app");
    // "chameleonaiapp://record" puts the route in the host; "/record" in the path.
    const route =
      url.host && url.host !== "app"
        ? `/${url.host}${url.pathname}`
        : url.pathname;
    const source = parseSource(url.searchParams.get("source"));

    if (route === "/record") {
      const mode = parseRecordMode(url.searchParams.get("mode")) ?? "video";
      if (source) {
        track("app/fast-access.opened", {
          source,
          action: mode === "photo" ? "record-photo" : "record-video",
        });
      }
      return `/record?mode=${mode}`;
    }
    if (route === "/call") {
      const id = url.searchParams.get("id") || FIRST_ENTRY_ID;
      if (source) track("app/fast-access.opened", { source, action: "call" });
      return `/call?id=${encodeURIComponent(id)}`;
    }
    return path;
  } catch {
    // Never crash here: an unreadable link just opens the app.
    return "/";
  }
}
