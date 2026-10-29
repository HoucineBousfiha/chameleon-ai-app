// Keeps everything outside the app in step with it: the quick actions on the
// app icon, and the widgets, controls and tiles (modules/fast-access). They
// show the app's language and the person's numbers for their region, so they
// are refreshed whenever either changes.

import { i18n } from "@/i18n";
import { setQuickActions } from "@/lib/fast-access/quick-actions";
import { setWidgetData } from "@/lib/fast-access/widget-data";
import {
  currentEmergencyInfo,
  subscribeEmergencyInfo,
} from "@/lib/region/detect";

let started = false;
let pending: ReturnType<typeof setTimeout> | null = null;

function sync() {
  const info = currentEmergencyInfo();
  setQuickActions(info);
  setWidgetData(info);
}

/** A burst of changes (e.g. reordering) refreshes once. */
function scheduleSync() {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    sync();
  }, 300);
}

/** Called once at startup (root layout). */
export function startFastAccessSync() {
  if (started) return;
  started = true;
  sync();
  subscribeEmergencyInfo(scheduleSync);
  i18n.on("languageChanged", scheduleSync);
}
