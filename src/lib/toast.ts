import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// Short, non-blocking feedback for main actions (see AGENTS.md, "Feedback
// toasts"). One at a time: a new toast replaces the current one. Callable
// from anywhere (screens, helpers); <ToastHost /> in the root layout shows it.

export type ToastTone = "success" | "error" | "info";

export type Toast = { id: number; message: string; tone: ToastTone };

const DURATION_MS: Record<ToastTone, number> = {
  success: 2600,
  info: 3200,
  // Errors stay longer: there is something to read.
  error: 4200,
};

let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function hideToast(id?: number) {
  if (!current || (id != null && current.id !== id)) return;
  current = null;
  if (timer) clearTimeout(timer);
  timer = null;
  emit();
}

/** Shows `message` (already translated) for a moment. */
export function showToast(message: string, tone: ToastTone = "success") {
  const toast: Toast = { id: nextId++, message, tone };
  current = toast;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => hideToast(toast.id), DURATION_MS[tone]);
  emit();
  // Screen readers hear it even though it isn't focused.
  AccessibilityInfo.announceForAccessibility(message);
}

export function useCurrentToast(): Toast | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
