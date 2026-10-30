import {
  contexts,
  fromBase64,
  KEY_BYTES,
  openValue,
  sealValue,
  toBase64,
  VaultError,
} from "@/lib/vault/format";
import { randomBytes, webAead } from "@/lib/vault/webcrypto";
import { serverEnv } from "@/server/env";

// Key grants: the data keys a person releases from their device for one
// analysis run. While the run waits in the queue they're kept sealed with
// the server's grant key (EVIDENCE_GRANT_KEY, never in the database) and
// bound to the incident, version and evidence, so a grant can't be reused
// for another file or run. Grants never go into queue events or step
// results (Inngest stores both), and they're deleted when the run ends.

/** Long enough for retries and a queued backlog; then it's gone. */
export const GRANT_TTL_MS = 2 * 60 * 60 * 1000;

export type GrantScope = {
  incidentId: string;
  version: number;
  evidenceId: string;
};

export type GrantSealer = {
  seal(scope: GrantScope, dataKey: Uint8Array): Promise<string>;
  open(scope: GrantScope, sealed: string): Promise<Uint8Array>;
};

/** A sealer with an explicit key (tests) or the server's own (live). */
export function grantSealer(key: Uint8Array): GrantSealer {
  if (key.length !== KEY_BYTES) throw new VaultError("bad_key");
  const context = (s: GrantScope) =>
    contexts.grant(s.incidentId, s.version, s.evidenceId);
  return {
    async seal(scope, dataKey) {
      if (dataKey.length !== KEY_BYTES) throw new VaultError("bad_key");
      return toBase64(
        await sealValue(webAead, key, randomBytes(12), dataKey, context(scope)),
      );
    },
    async open(scope, sealed) {
      return openValue(webAead, key, fromBase64(sealed), context(scope));
    },
  };
}

/**
 * The server's sealer. The key is read when a grant is sealed or opened,
 * not when routes start: a route that never touches keys can't fail on it.
 */
export function liveGrantSealer(): GrantSealer {
  const sealer = () => grantSealer(fromBase64(serverEnv("EVIDENCE_GRANT_KEY")));
  return {
    seal: (scope, dataKey) => sealer().seal(scope, dataKey),
    open: (scope, sealed) => sealer().open(scope, sealed),
  };
}
