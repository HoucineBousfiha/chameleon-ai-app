import {
  APP_VERSION_HEADER,
  isOutdated,
  isVersion,
  type UpdateRequired,
} from "@/lib/app-version";

// Refuses API requests from app builds older than MIN_APP_VERSION (unset:
// every version is served). Only requests that say their version are
// checked, so webhooks, Inngest and the /open page are never refused.

export function minimumAppVersion(): string | null {
  const value = process.env.MIN_APP_VERSION?.trim();
  return isVersion(value) ? value : null;
}

/** The 426 to send back, or null when this build is served. */
export function refuseOutdatedApp(
  request: Request,
  minimum: string | null = minimumAppVersion(),
): Response | null {
  const version = request.headers.get(APP_VERSION_HEADER);
  if (!minimum || !isOutdated(version, minimum)) return null;
  const body: UpdateRequired = { error: "update_required", minimumVersion: minimum };
  return Response.json(body, {
    status: 426,
    headers: { "Cache-Control": "no-store" },
  });
}
