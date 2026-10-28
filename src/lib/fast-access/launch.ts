// The fast path from a shortcut to the camera.
//
// Widgets, Lock Screen widgets and Android tiles open the app with a link,
// which Expo Router opens as the first screen (src/app/+native-intent.tsx).
// App icon quick actions and iOS controls give no link: the request is read
// here, synchronously, before the first frame, so the camera opens over Home
// at once instead of after Home and its intro. Either way, a cold start for
// the camera skips the intro, keeps the native splash only until the camera
// screen draws (src/components/splash/intro.tsx), and pushes background work
// back (src/app/_layout.tsx).

import * as Linking from "expo-linking";
import * as QuickActions from "expo-quick-actions";
import { router, type Href } from "expo-router";
import { useEffect } from "react";

import {
  addLaunchRequestListener,
  consumeLaunchRequest,
} from "../../../modules/fast-access";

import { track } from "@/lib/events/track";
import {
  hrefFor,
  isFastAccessAction,
  parseFastAccessLink,
  type FastAccessAction,
  type FastAccessSource,
} from "@/lib/fast-access/links";
import { getLaunchFlow } from "@/lib/launch/launch-flow";

type Request = { action: FastAccessAction; source: FastAccessSource };

function quickActionRequest(
  action: QuickActions.Action | null | undefined,
): Request | null {
  const name = action?.params?.action;
  return isFastAccessAction(name)
    ? { action: name, source: "quick-action" }
    : null;
}

function controlRequest(action: string | null): Request | null {
  return isFastAccessAction(action) ? { action, source: "control" } : null;
}

function linkAction(): FastAccessAction | null {
  const url = Linking.getLinkingURL();
  if (!url) return null;
  try {
    return parseFastAccessLink(url)?.action ?? null;
  } catch {
    return null;
  }
}

// Read once, at the first line of JavaScript.
let startupRequest: Request | null =
  quickActionRequest(QuickActions.initial) ??
  controlRequest(consumeLaunchRequest());

const startupAction = startupRequest?.action ?? linkAction();

/**
 * This cold start is for the camera: no intro, the camera screen ends the
 * splash, background work waits. Not before onboarding is finished (the
 * camera is behind it).
 */
export const launchedForCapture =
  getLaunchFlow() === "home" &&
  (startupAction === "record-video" || startupAction === "record-photo");

/**
 * The launch request, once. A plain function on purpose: the React Compiler
 * mustn't see this module variable being read and cleared inside the hook.
 */
function takeStartupRequest(): Request | null {
  const request = startupRequest;
  startupRequest = null;
  return request;
}

function open(request: Request) {
  track("app/fast-access.opened", request);
  router.navigate(hrefFor(request.action) as Href);
}

/**
 * Opens what a quick action or control asked for: the one that launched the
 * app, then any while it runs. Used in the group layouts (onboarding, tabs):
 * navigating needs a mounted navigator. The launch request is taken once,
 * whichever mounts first.
 */
export function useFastAccessRouting() {
  useEffect(() => {
    const startup = takeStartupRequest();
    if (startup) open(startup);
    const quickActions = QuickActions.addListener((action) => {
      const request = quickActionRequest(action);
      if (request) open(request);
    });
    const controls = addLaunchRequestListener((action) => {
      const request = controlRequest(action);
      if (request) open(request);
    });
    return () => {
      quickActions.remove();
      controls.remove();
    };
  }, []);
}
