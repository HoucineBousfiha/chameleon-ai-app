import { signedFileUrl } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { inngest } from "@/server/inngest/client";
import type { VaultServiceDeps } from "@/server/vault/service";

export function vaultDeps(): VaultServiceDeps {
  return {
    store: drizzleStore,
    signedUrl: (path, ttl) => signedFileUrl(path, ttl),
    async notify({ userId, exceptToken }) {
      await inngest.send({
        name: "push/notify.requested",
        data: { userId, kind: "recovery_changed", exceptToken },
      });
    },
  };
}
