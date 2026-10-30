import {
  authenticateAsync,
  getEnrolledLevelAsync,
  SecurityLevel,
} from "expo-local-authentication";
import { useCallback, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { track } from "@/lib/events/track";

// Evidence (photos, videos, voice notes, details) opens only after Face ID,
// fingerprint or the phone's passcode. Unlocked once, it stays open until the
// app goes to the background. Held in memory only: a restart always relocks.
//
// Two exceptions keep it usable without weakening it:
// - the person who just recorded an incident may open that one incident
//   (they are holding the phone and created it seconds ago);
// - relocking waits while evidence is being saved (a voice note finishing in
//   the background), so locking never interrupts a save.

export type UnlockResult = "success" | "cancelled" | "failed" | "unprotected";

let unlocked = false;
const freshIncidents = new Set<string>();
let busy = 0;
let relockPending = false;
let inFlight: Promise<UnlockResult> | null = null;
const listeners = new Set<() => void>();
const relockListeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

/**
 * Runs each time evidence relocks (the app left the foreground), even if
 * nothing was unlocked: decrypted copies must not outlive the visit.
 */
export function onRelock(listener: () => void) {
  relockListeners.add(listener);
  return () => {
    relockListeners.delete(listener);
  };
}

function relock() {
  if (busy > 0) {
    relockPending = true;
    return;
  }
  relockPending = false;
  relockListeners.forEach((listener) => listener());
  if (!unlocked && freshIncidents.size === 0) return;
  unlocked = false;
  freshIncidents.clear();
  emit();
}

// The Face ID / passcode sheet itself can move the app to "background" on
// iOS, and that event may arrive just after authentication succeeds. Those
// transitions aren't the person leaving: ignore them while the prompt is up
// and until the app is active again (at most AUTH_SETTLE_MS later, so a real
// departure right after is still caught; Android never changes state here).
const AUTH_SETTLE_MS = 1500;
let authenticating = false;
let settleUntil = 0;

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    settleUntil = 0;
    return;
  }
  if (state !== "background") return;
  if (authenticating || Date.now() < settleUntil) return;
  relock();
});

export function hasEvidenceAccess(incidentId?: string) {
  return unlocked || (incidentId != null && freshIncidents.has(incidentId));
}

/** The person just recorded this incident: let them open it without unlocking. */
export function grantFreshIncident(incidentId: string) {
  freshIncidents.add(incidentId);
  emit();
}

/** Wrap work that must not be cut off by relocking (e.g. saving a recording). */
export async function withEvidenceTask<T>(task: () => Promise<T>): Promise<T> {
  busy++;
  try {
    return await task();
  } finally {
    busy--;
    if (busy === 0 && relockPending) relock();
  }
}

/**
 * Asks for Face ID / fingerprint / passcode. A phone with no lock at all
 * can't protect anything: access is allowed and reported as "unprotected".
 */
export function unlockEvidence(prompt: {
  message: string;
  cancel: string;
}): Promise<UnlockResult> {
  if (unlocked) return Promise.resolve("success");
  inFlight ??= (async (): Promise<UnlockResult> => {
    let result: UnlockResult;
    try {
      const level = await getEnrolledLevelAsync();
      if (level === SecurityLevel.NONE) {
        result = "unprotected";
      } else {
        authenticating = true;
        let auth;
        try {
          auth = await authenticateAsync({
            promptMessage: prompt.message,
            cancelLabel: prompt.cancel,
            disableDeviceFallback: false,
          });
        } finally {
          authenticating = false;
          settleUntil = Date.now() + AUTH_SETTLE_MS;
        }
        result = auth.success
          ? "success"
          : auth.error === "user_cancel" ||
              auth.error === "system_cancel" ||
              auth.error === "app_cancel"
            ? "cancelled"
            : "failed";
      }
    } catch {
      result = "failed";
    }
    if (result === "success" || result === "unprotected") {
      unlocked = true;
      emit();
    }
    track("app/security.evidence-unlock", { result });
    inFlight = null;
    return result;
  })();
  return inFlight;
}

/** Whether this incident's evidence can be shown right now; updates live. */
export function useEvidenceAccess(incidentId?: string) {
  const subscribe = useCallback((listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, []);
  // The snapshot *is* the answer. Computing it outside the store read would
  // let the React Compiler memoize it per incidentId and never update it.
  return useSyncExternalStore(subscribe, () => hasEvidenceAccess(incidentId));
}
