import { track } from "@/lib/events/track";
import { parseFastAccessLink } from "@/lib/fast-access/links";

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
    const link = parseFastAccessLink(path);
    if (!link) return path;
    if (link.source) {
      track("app/fast-access.opened", {
        source: link.source,
        action: link.action,
      });
    }
    return link.href;
  } catch {
    // Never crash here: an unreadable link just opens the app.
    return "/";
  }
}
