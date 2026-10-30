import { eventType, staticSchema } from "inngest";

import type { DocumentKind } from "@/lib/guidance/model";
import type { PushKind } from "@/lib/push/model";

// "Tell this person's devices": sent by the jobs that finish something the
// person is waiting for. The event id is fixed per incident, run and kind,
// so a retried job never notifies twice.

export const pushRequested = eventType("push/notify.requested", {
  schema: staticSchema<{
    userId: string;
    kind: PushKind;
    incidentId?: string;
    documentKind?: DocumentKind;
    exceptToken?: string | null;
  }>(),
});
