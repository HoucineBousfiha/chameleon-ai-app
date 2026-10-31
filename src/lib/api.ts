// Every call to the app's API goes through here, so none can hang: on a
// slow or stalled connection the request is given up after a time limit
// and the screen shows its "couldn't load / try again" state, instead of a
// skeleton for the minute iOS would otherwise wait. File uploads have their
// own stall rule (src/lib/incidents/analysis.ts).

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
  return fetch(input, { ...init, signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
}
