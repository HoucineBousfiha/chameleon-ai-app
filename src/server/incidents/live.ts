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
  return Response.json(result.body, { status: result.status });
}
