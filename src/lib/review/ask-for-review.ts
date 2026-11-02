import { requireOptionalNativeModule } from "expo";
import type * as StoreReviewModule from "expo-store-review";

import { mayAsk } from "@/lib/review/rules";
import { preferences } from "@/lib/storage";

// The system's "Enjoying Chameleon AI?" rating prompt (App Store / Google
// Play in-app review), asked rarely and only at a calm, good moment: right
// after the person finished something useful (marked a next step done,
// reviewed a document). Never during an incident, never on a screen that
// shows safety warnings, never in the first days. The system itself also
// limits how often it appears (iOS: 3 times a year).
//
// expo-store-review is native: a build made before it was added has no such
// module, so it's loaded only when present.

const KEYS = { asks: "review.asks", firstSeen: "review.firstSeen" } as const;

type StoreReview = typeof StoreReviewModule;
let module_: StoreReview | null | undefined;
function load(): StoreReview | null {
  if (module_ !== undefined) return module_;
  module_ = requireOptionalNativeModule("ExpoStoreReview")
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("expo-store-review") as StoreReview)
    : null;
  return module_;
}

function asks(): number[] {
  try {
    const parsed = JSON.parse(preferences.get(KEYS.asks) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((n) => typeof n === "number")
      : [];
  } catch {
    return [];
  }
}

/**
 * The person pressed "Rate" (the first-launch journey): ask now, without the
 * rules above, since they asked for it. Counts as an ask, so the prompt doesn't
 * come back soon. The system still decides whether it appears.
 */
export async function askForReviewNow() {
  const StoreReview = load();
  if (!StoreReview) return;
  try {
    if (!(await StoreReview.hasAction())) return;
    preferences.set(KEYS.asks, JSON.stringify([...asks(), Date.now()]));
    await StoreReview.requestReview();
  } catch {
    // No store on this device (simulator, sideloaded build): nothing to do.
  }
}

/** Remembered at launch, so "the first days" can be told apart. */
export function noteAppUse(now = Date.now()) {
  if (!preferences.get(KEYS.firstSeen))
    preferences.set(KEYS.firstSeen, String(now));
}

/**
 * After a good moment. `calm`: the screen shows no safety warning. Never
 * throws, never waits on anything the person is doing.
 */
export async function maybeAskForReview({ calm }: { calm: boolean }) {
  if (!calm) return;
  const StoreReview = load();
  if (!StoreReview) return;
  const now = Date.now();
  const firstSeen = Number(preferences.get(KEYS.firstSeen) ?? now);
  const previous = asks();
  if (!mayAsk(now, firstSeen, previous)) return;
  try {
    if (!(await StoreReview.hasAction())) return;
    preferences.set(KEYS.asks, JSON.stringify([...previous, now]));
    // A moment after the screen has settled (the toast, the check mark).
    setTimeout(() => void StoreReview.requestReview().catch(() => {}), 1500);
  } catch {
    // No store on this device (simulator, sideloaded build): nothing to do.
  }
}
