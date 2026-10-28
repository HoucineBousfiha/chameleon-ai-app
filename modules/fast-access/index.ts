import { requireOptionalNativeModule, type NativeModule } from "expo";

// Shares what the widgets, iOS controls and Android tiles show (labels in the
// app's language, the person's emergency numbers) and refreshes them.
// iOS: App Group defaults read by targets/widgets. Android: shared
// preferences read by the widgets and tiles in ./android.
// Also passes on what an iOS control asked the app to open.

type Events = { onLaunchRequest(event: { action: string }): void };

declare class FastAccessNative extends NativeModule<Events> {
  setData(json: string): void;
  consumeLaunchRequest(): string | null;
  consumePendingCalls(): string;
}

// Optional: a development build made before this module existed has no
// native side; the app works the same, only the widgets aren't updated.
const native = requireOptionalNativeModule<FastAccessNative>("FastAccess");

export function setFastAccessData(json: string) {
  native?.setData(json);
}

/** What a control asked for when it launched the app, once; else null. */
export function consumeLaunchRequest(): string | null {
  return native?.consumeLaunchRequest?.() ?? null;
}

/** A control used while the app is running. */
export function addLaunchRequestListener(listener: (action: string) => void) {
  const sub = native?.addListener("onLaunchRequest", (event) =>
    listener(event.action),
  );
  return { remove: () => sub?.remove() };
}

/** A call made from a widget, control or tile without opening the app. */
export type PendingCall = {
  service: string;
  number: string;
  source: string;
  /** Where the numbers applied, or null if unknown. */
  country: string | null;
  /** Seconds since 1970. */
  at: number;
};

/** Calls made outside the app since it last ran, once; then cleared. */
export function consumePendingCalls(): PendingCall[] {
  try {
    const parsed: unknown = JSON.parse(native?.consumePendingCalls?.() ?? "[]");
    return Array.isArray(parsed) ? (parsed as PendingCall[]) : [];
  } catch {
    return [];
  }
}
