import { openPage } from "@/server/app-links";
import { withSentry } from "@/server/sentry";

// /open?to=/incident/…/report&l=fr: opens the app on a screen, from a
// button in an email (src/server/app-links.ts).

export const GET = withSentry("/open", async (request: Request) =>
  openPage(new URL(request.url), request.headers.get("user-agent") ?? ""),
);
