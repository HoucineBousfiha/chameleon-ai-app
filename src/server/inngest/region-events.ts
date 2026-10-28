import { eventType, staticSchema } from "inngest";

import type { RegionSource } from "@/lib/region/resolve";

// Sent by /api/region. Country codes are validated there (ISO list).

/** A country's emergency numbers are missing or due for a refresh. */
export const emergencyNumbersRequested = eventType(
  "region/emergency-numbers.requested",
  { schema: staticSchema<{ country: string; day: string }>() },
);

/** Where an install is, at country level. No IP address, no coordinates. */
export const installRegionDetected = eventType("region/install.detected", {
  schema: staticSchema<{
    installId: string;
    country: string;
    source: RegionSource;
    ipCountry: string | null;
    detectedAt: string;
  }>(),
});
