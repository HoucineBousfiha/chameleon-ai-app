// Every call to the app's API goes through here, so none can hang: on a
// slow or stalled connection the request is given up after a time limit
// and the screen shows its "couldn't load / try again" state, instead of a
// skeleton for the minute iOS would otherwise wait. File uploads have their
// own stall rule (src/lib/incidents/analysis.ts). Each request says which
// app version sent it; a 426 means the server no longer serves this build
// (src/lib/app-update.ts shows "Update the app").

import { appVersion, noteUpdateRequired } from "@/lib/app-update";
import { APP_VERSION_HEADER, type UpdateRequired } from "@/lib/app-version";

/** Long enough for a slow mobile connection, short enough to not feel stuck. */
export const API_TIMEOUT_MS = 20_000;

export function apiFetch(
  input: string,
  init: RequestInit = {},
  timeoutMs: number = API_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // A caller's own signal still cancels it.
  init.signal?.addEventListener("abort", () => controller.abort());
  const headers = new Headers(init.headers);
  headers.set(APP_VERSION_HEADER, appVersion);
  return fetch(input, { ...init, headers, signal: controller.signal })
    .then((response) => {
      if (response.status === 426) void noticeRefusal(response);
      return response;
    })
    .finally(() => clearTimeout(timer));
}

async function noticeRefusal(response: Response) {
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as UpdateRequired | null;
  if (body?.error === "update_required") noteUpdateRequired(body.minimumVersion);
}
