import { useEffect } from "react";
import { AppState } from "react-native";

import { onPushReceived } from "@/lib/push/notifications";

// When what the server holds may have just changed: a notification arrived
// while the app is open (report ready, plan ready…), or the app came back
// to the foreground (one may have arrived meanwhile). Screens refresh then,
// so a status changes when it happens, not at the next poll.

export function subscribeServerChanges(listener: () => void): () => void {
  const offPush = onPushReceived(listener);
  let last = AppState.currentState;
  const appState = AppState.addEventListener("change", (next) => {
    if (next === "active" && last !== "active") listener();
    last = next;
  });
  return () => {
    offPush();
    appState.remove();
  };
}

/** Calls `refresh` whenever server data may have changed (see above). */
export function useServerChanges(refresh: () => void) {
  useEffect(() => subscribeServerChanges(refresh), [refresh]);
}
