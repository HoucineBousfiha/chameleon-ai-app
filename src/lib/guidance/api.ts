import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AppLanguage } from "@/i18n/languages";
import { apiFetch } from "@/lib/api";
import { paymentAnswer, type PaidOutcome } from "@/lib/billing/payment";
import { useServerChanges } from "@/lib/live-updates";
import {
  parseGuidanceView,
  parseIncidentDocument,
  type ActionProgress,
  type ActionType,
  type DocumentKind,
  type GeocodeResult,
  type GuidanceAnswer,
  type GuidanceView,
  type IncidentDocument,
  type PlaceCategory,
  type PlacesResponse,
  type StoredActionStatus,
} from "@/lib/guidance/model";

// The guidance plan, its progress and documents, from the server. Polls
// about every 2 s while a plan or a document is being prepared (no
// websockets), like the report, and refreshes at once when a notification
// arrives or the app comes back (live-updates.ts).

const POLL_MS = 2000;

type GetToken = () => Promise<string | null>;

async function call(
  getToken: GetToken,
  path: string,
  init: RequestInit = {},
): Promise<Response | null> {
  const token = await getToken();
  if (!token) return null;
  return apiFetch(path, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
    },
  });
}

export type GuidanceState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "not-sent" }
  | { kind: "unavailable" }
  | { kind: "loaded"; view: GuidanceView };

const planRunning = (view: GuidanceView) =>
  (view.status === "queued" || view.status === "processing") && !view.stalled;

/** The incident's guidance; polls while a plan is being prepared. */
export function useGuidance(incidentId: string) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [state, setState] = useState<GuidanceState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const tokenRef = useRef(getToken);
  useEffect(() => {
    tokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      let next: GuidanceState;
      try {
        const response = await call(
          () => tokenRef.current(),
          `/api/incidents/${incidentId}/guidance`,
        );
        if (!response) next = { kind: "signed-out" };
        else if (response.status === 404) next = { kind: "not-sent" };
        else if (!response.ok) next = { kind: "unavailable" };
        else {
          const view = parseGuidanceView(await response.json());
          next = view ? { kind: "loaded", view } : { kind: "unavailable" };
        }
      } catch {
        next = { kind: "unavailable" };
      }
      if (!alive) return;
      setState((previous) =>
        next.kind === "unavailable" && previous.kind === "loaded"
          ? previous
          : next,
      );
      if (next.kind === "loaded" ? planRunning(next.view) : next.kind === "unavailable") {
        timer = setTimeout(load, POLL_MS);
      }
    };
    void load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [incidentId, isLoaded, isSignedIn, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  useServerChanges(refresh);
  /** Applies a change the server confirmed, without a round trip. */
  const update = useCallback(
    (change: (view: GuidanceView) => GuidanceView) =>
      setState((s) => (s.kind === "loaded" ? { kind: "loaded", view: change(s.view) } : s)),
    [],
  );
  const current: GuidanceState =
    isLoaded && !isSignedIn ? { kind: "signed-out" } : state;
  return { state: current, refresh, update };
}

/**
 * Asks for the plan (or a new one). Paid (PLAN.md Phase 11): sends the
 * cost the person was shown; the server answers 402 when it isn't paid
 * for and 409 `cost_changed` when it costs more (src/lib/billing/payment.ts).
 */
export async function requestPlan(
  getToken: GetToken,
  incidentId: string,
  language: AppLanguage,
  country?: string,
  expectedCost: number | null = null,
): Promise<PaidOutcome<"requested" | "no-report">> {
  try {
    const response = await call(getToken, `/api/incidents/${incidentId}/guidance`, {
      method: "POST",
      body: JSON.stringify({
        language,
        ...(country ? { country } : {}),
        ...(expectedCost !== null ? { expectedCost } : {}),
      }),
    });
    if (!response) return { result: "failed", status: null };
    const paid = await paymentAnswer(response);
    if (paid) return paid;
    if (response.status === 409) return { result: "ok", value: "no-report" };
    return response.ok
      ? { result: "ok", value: "requested" }
      : { result: "failed", status: response.status };
  } catch {
    return { result: "failed", status: null };
  }
}

export async function saveGuidanceAnswers(
  getToken: GetToken,
  incidentId: string,
  version: number,
  answers: { questionId: string; answer: string }[],
): Promise<GuidanceAnswer[] | null> {
  try {
    const response = await call(
      getToken,
      `/api/incidents/${incidentId}/guidance/answers`,
      { method: "POST", body: JSON.stringify({ version, answers }) },
    );
    if (!response?.ok) return null;
    const body = (await response.json()) as { answers?: GuidanceAnswer[] };
    return Array.isArray(body.answers) ? body.answers : null;
  } catch {
    return null;
  }
}

export async function setActionStatus(
  getToken: GetToken,
  incidentId: string,
  actionType: ActionType,
  status: StoredActionStatus,
): Promise<ActionProgress | null> {
  try {
    const response = await call(
      getToken,
      `/api/incidents/${incidentId}/guidance/progress`,
      { method: "POST", body: JSON.stringify({ actionType, status }) },
    );
    if (!response?.ok) return null;
    const body = (await response.json()) as { progress?: ActionProgress };
    return body.progress ?? null;
  } catch {
    return null;
  }
}

// --- documents --------------------------------------------------------------

export type DocumentState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "unavailable" }
  | { kind: "loaded"; document: IncidentDocument };

const documentPath = (incidentId: string, kind: DocumentKind) =>
  `/api/incidents/${incidentId}/documents/${kind}`;

async function readDocument(response: Response | null) {
  if (!response?.ok) return null;
  return parseIncidentDocument(await response.json());
}

/** One document; polls while it's being written. */
export function useIncidentDocument(incidentId: string, kind: DocumentKind) {
  const { getToken } = useAuth();
  const [state, setState] = useState<DocumentState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const tokenRef = useRef(getToken);
  useEffect(() => {
    tokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      let next: DocumentState;
      try {
        const response = await call(() => tokenRef.current(), documentPath(incidentId, kind));
        if (response?.status === 404) next = { kind: "missing" };
        else {
          const document = await readDocument(response);
          next = document ? { kind: "loaded", document } : { kind: "unavailable" };
        }
      } catch {
        next = { kind: "unavailable" };
      }
      if (!alive) return;
      setState(next);
      if (next.kind === "loaded" && next.document.status === "generating") {
        timer = setTimeout(load, POLL_MS);
      }
    };
    void load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [incidentId, kind, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  useServerChanges(refresh);
  const replace = useCallback(
    (document: IncidentDocument) => setState({ kind: "loaded", document }),
    [],
  );
  return { state, refresh, replace };
}

/**
 * Prepares a document (again). Checklists are free; written documents are
 * paid like a plan (402 / 409 `cost_changed`).
 */
export async function prepareDocument(
  getToken: GetToken,
  incidentId: string,
  kind: DocumentKind,
  language: AppLanguage,
  expectedCost: number | null = null,
): Promise<PaidOutcome<IncidentDocument>> {
  try {
    const response = await call(getToken, documentPath(incidentId, kind), {
      method: "POST",
      body: JSON.stringify({ language, ...(expectedCost !== null ? { expectedCost } : {}) }),
    });
    if (!response) return { result: "failed", status: null };
    const paid = await paymentAnswer(response);
    if (paid) return paid;
    const document = await readDocument(response);
    return document
      ? { result: "ok", value: document }
      : { result: "failed", status: response.status };
  } catch {
    return { result: "failed", status: null };
  }
}

export async function saveDocument(
  getToken: GetToken,
  incidentId: string,
  kind: DocumentKind,
  edits: {
    blocks?: Record<string, string>;
    fields?: Record<string, string>;
    items?: Record<string, boolean>;
    review?: boolean;
  },
): Promise<IncidentDocument | null> {
  try {
    const response = await call(getToken, documentPath(incidentId, kind), {
      method: "PUT",
      body: JSON.stringify(edits),
    });
    return await readDocument(response);
  } catch {
    return null;
  }
}

// --- places -----------------------------------------------------------------

export async function findPlaces(
  getToken: GetToken,
  request: {
    incidentId: string;
    actionType: ActionType;
    category: PlaceCategory;
    latitude: number;
    longitude: number;
    radiusM: number;
    language: AppLanguage;
    country: string | null;
  },
): Promise<PlacesResponse | null> {
  try {
    const response = await call(getToken, "/api/places/nearby", {
      method: "POST",
      body: JSON.stringify(request),
    });
    if (!response?.ok) return null;
    return (await response.json()) as PlacesResponse;
  } catch {
    return null;
  }
}

export async function geocode(
  getToken: GetToken,
  query: string,
  language: AppLanguage,
  country: string | null,
): Promise<GeocodeResult[] | null> {
  try {
    const response = await call(getToken, "/api/places/geocode", {
      method: "POST",
      body: JSON.stringify({ query, language, country }),
    });
    if (!response?.ok) return null;
    const body = (await response.json()) as { results?: GeocodeResult[] };
    return Array.isArray(body.results) ? body.results : null;
  } catch {
    return null;
  }
}
