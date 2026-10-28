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
