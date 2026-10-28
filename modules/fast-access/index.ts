import { requireOptionalNativeModule } from "expo";

// Shares what the widgets, iOS controls and Android tiles show (labels in the
// app's language, the person's emergency numbers) and refreshes them.
// iOS: App Group defaults read by targets/widgets. Android: shared
// preferences read by the widgets and tiles in ./android.

type FastAccessNative = { setData(json: string): void };

// Optional: a development build made before this module existed has no
// native side; the app works the same, only the widgets aren't updated.
const native = requireOptionalNativeModule<FastAccessNative>("FastAccess");

export function setFastAccessData(json: string) {
  native?.setData(json);
}
