import { signedFileUrl } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import type { VaultServiceDeps } from "@/server/vault/service";

export function vaultDeps(): VaultServiceDeps {
  return {
    store: drizzleStore,
    signedUrl: (path, ttl) => signedFileUrl(path, ttl),
  };
}
