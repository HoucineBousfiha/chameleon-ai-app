import type { DailyLimit } from "@/lib/billing/model";
import { billingDeps } from "@/server/billing/live";
import { authorizeOperation, settleOperation } from "@/server/billing/service";
import { deleteFile, fileDetails, signUpload } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import type { ServiceDeps, ServiceResult } from "@/server/incidents/service";
import { inngest } from "@/server/inngest/client";
import { liveGrantSealer } from "@/server/vault/grants";

// The incident service's real dependencies, for the API routes.

export function serviceDeps(): ServiceDeps {
  return {
    store: drizzleStore,
    storage: { signUpload, fileDetails, deleteFile },
    grants: liveGrantSealer(),
    billing: {
      authorize: (input) => authorizeOperation(billingDeps(), input),
      async release(chargeId, reason) {
        await settleOperation(billingDeps(), chargeId, { success: false, reason });
      },
    },
    queue: {
      async send(event) {
        await inngest.send(event);
      },
    },
    now: () => new Date(),
  };
}

export function respond<T>(result: ServiceResult<T>): Response {
  if (result.status === 204) return new Response(null, { status: 204 });
  const response = Response.json(result.body, { status: result.status });
  const body = result.body as Partial<DailyLimit> | null;
  if (body?.error === "daily_limit" && body.retryAfterS) {
    response.headers.set("Retry-After", String(body.retryAfterS));
  }
  return response;
}
