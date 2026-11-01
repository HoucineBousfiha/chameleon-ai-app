import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";

import { useUpdateRequired } from "@/lib/app-update";

// Opens "Update the app" when the server refuses this build. Not again for
// a while after "Not now": the app keeps working without the server, and
// each refused request would otherwise bring the screen straight back.
const REMIND_AFTER_MS = 30 * 60_000;

export function UpdateRequiredGate() {
  const required = useUpdateRequired();
  const pathname = usePathname();
  const shownAt = useRef<number | null>(null);

  useEffect(() => {
    if (!required || pathname === "/update-app") return;
    const now = Date.now();
    if (shownAt.current !== null && now - shownAt.current < REMIND_AFTER_MS) return;
    shownAt.current = now;
    router.push("/update-app");
  }, [required, pathname]);

  return null;
}
