import { useSyncExternalStore } from "react";

import type { Answers, Personalized } from "@/lib/onboarding/model";
import { preferences } from "@/lib/storage";

// Where the person is in the first-launch journey and what they answered.
// Kept on this device, so a killed app resumes at the same step. Cleared when
// the journey ends.

export const JOURNEY_STEPS = [
  "moment",
  "promise",
  "worries",
  "hardest",
  "history",
  "mirror",
  "home",
  "capture",
  "details",
  "analyzing",
  "report",
  "plan",
  "access",
  "review",
  "summary",
  "paid",
  "commit",
  "paywall",
] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

export type JourneyState = {
  step: JourneyStep;
  answers: Answers;
  personalized: Personalized | null;
  /** Which answers and language `personalized` was written for. */
  personalizedKey: string | null;
};

const KEY = "onboarding.journey.v1";
const INITIAL: JourneyState = {
  step: "moment",
  answers: { worries: [], hardest: null, history: null },
  personalized: null,
  personalizedKey: null,
};

function read(): JourneyState {
  try {
    const saved = JSON.parse(preferences.get(KEY) ?? "null") as JourneyState | null;
    if (saved && JOURNEY_STEPS.includes(saved.step) && saved.answers) return saved;
  } catch {
    // Unreadable: start over.
  }
  return INITIAL;
}

let state = read();
const listeners = new Set<() => void>();

function set(next: JourneyState) {
  state = next;
  preferences.set(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

export const getJourney = () => state;

export function useJourney(): JourneyState {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getJourney);
}

export function goToStep(step: JourneyStep) {
  set({ ...state, step });
}

export function setAnswers(patch: Partial<Answers>) {
  set({ ...state, answers: { ...state.answers, ...patch } });
}

export function setPersonalized(personalized: Personalized, key: string) {
  set({ ...state, personalized, personalizedKey: key });
}

export function clearJourney() {
  state = INITIAL;
  preferences.remove(KEY);
  listeners.forEach((listener) => listener());
}
