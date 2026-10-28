import { useEffect, useState } from "react";

import type { IncidentLocation } from "@/lib/incidents/repository";
import { getLocatePermission, locateHere } from "@/lib/location";

/**
 * Where the person is filming, if location access was already granted (for
 * incidents). Never asks here: the camera must open straight to recording.
 * The first capture saves it to the new incident (the scene, not wherever
 * the person is later when they add details).
 */
export function useSceneLocation(): IncidentLocation | null {
  const [location, setLocation] = useState<IncidentLocation | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if ((await getLocatePermission()) !== "granted") return;
      const result = await locateHere({ ask: false });
      if (alive && result.ok) setLocation(result.location);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return location;
}
