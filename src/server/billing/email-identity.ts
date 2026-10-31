// One free analysis per email address, not only per account (PLAN.md Phase
// 11): deleting an account and signing up again with the same address, or
// a disguised form of it, doesn't bring the free analysis back.
//
// An address is reduced to the mailbox it really reaches: case, Unicode
// forms and a trailing dot don't count; "+tags" are dropped; Gmail ignores
// dots; providers' alias domains are folded into one (googlemail.com →
// gmail.com, me.com → icloud.com, pm.me → proton.me…). The result is never
// stored as such: only a keyed fingerprint (HMAC-SHA256 with a server
// secret), which can't be turned back into the address or be checked
// against a list of addresses without the key. Throwaway-mailbox domains
// get no free analysis at all.

/** Domains that are the same mailbox under another name. */
const DOMAIN_ALIASES: Record<string, string> = {
  "googlemail.com": "gmail.com",
  "me.com": "icloud.com",
  "mac.com": "icloud.com",
  "protonmail.com": "proton.me",
  "protonmail.ch": "proton.me",
  "pm.me": "proton.me",
  "ya.ru": "yandex.ru",
  "yandex.com": "yandex.ru",
  "yandex.by": "yandex.ru",
  "yandex.kz": "yandex.ru",
  "yandex.ua": "yandex.ru",
};

/** Providers where dots in the local part make no difference. */
const DOTS_IGNORED = new Set(["gmail.com"]);

/**
 * Throwaway-mailbox services: an inbox for minutes, no account. Not
 * exhaustive; the most used ones, including those common in the region.
 */
const DISPOSABLE = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "20minutemail.com",
  "33mail.com",
  "anonaddy.me",
  "burnermail.io",
  "byom.de",
  "discard.email",
  "dispostable.com",
  "dropmail.me",
  "emailondeck.com",
  "emailfake.com",
  "fakeinbox.com",
  "fakemail.net",
  "getairmail.com",
  "getnada.com",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "harakirimail.com",
  "inboxkitten.com",
  "incognitomail.org",
  "mail.tm",
  "mail-temp.com",
  "mailcatch.com",
  "maildrop.cc",
  "mailinator.com",
  "mailinator.net",
  "mailnesia.com",
  "mailpoof.com",
  "mintemail.com",
  "mohmal.com",
  "moakt.com",
  "mytemp.email",
  "nada.email",
  "sharklasers.com",
  "spam4.me",
  "spamgourmet.com",
  "temp-mail.io",
  "temp-mail.org",
  "tempail.com",
  "tempmail.com",
  "tempmail.dev",
  "tempmail.net",
  "tempmail.plus",
  "tempmailo.com",
  "tempr.email",
  "throwawaymail.com",
  "tmail.ws",
  "tmpmail.org",
  "trashmail.com",
  "trashmail.de",
  "trashmail.net",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
]);

/**
 * The mailbox an address reaches, in one canonical form, or null if it
 * isn't an address. Never stored: only its fingerprint is.
 */
export function canonicalEmail(address: string): string | null {
  const value = address.normalize("NFKC").trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at <= 0 || at === value.length - 1) return null;
  let local = value.slice(0, at);
  let domain = value.slice(at + 1).replace(/\.+$/, "");
  // Internationalised domains may arrive as Unicode: kept as they are.
  if (/[\s@]/.test(domain) || !domain.includes(".") || domain.startsWith(".")) return null;
  domain = DOMAIN_ALIASES[domain] ?? domain;
  // Sub-addressing ("name+anything") reaches the same mailbox everywhere
  // it's supported; elsewhere, two people rarely differ only by a +tag.
  local = local.split("+")[0];
  if (DOTS_IGNORED.has(domain)) local = local.replace(/\./g, "");
  // Quotes and surrounding dots don't change the mailbox either.
  local = local.replace(/^"|"$/g, "").replace(/^\.+|\.+$/g, "");
  if (!local) return null;
  return `${local}@${domain}`;
}

/** A throwaway mailbox (or a subdomain of one). */
export function isDisposable(canonical: string): boolean {
  const domain = canonical.slice(canonical.lastIndexOf("@") + 1);
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (DISPOSABLE.has(parts.slice(i).join("."))) return true;
  }
  return false;
}

const encoder = new TextEncoder();

/** Keyed fingerprint of a canonical address (hex HMAC-SHA256). */
export async function emailFingerprint(canonical: string, key: Uint8Array): Promise<string> {
  const hmacKey = await crypto.subtle.importKey(
    "raw",
    key as Uint8Array<ArrayBuffer>,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", hmacKey, encoder.encode(`trial-email:v1:${canonical}`));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export type TrialIdentity =
  /** Fingerprints of every verified address (at least one). */
  | { eligible: true; fingerprints: string[] }
  /** No verified address, or only throwaway ones: no free analysis. */
  | { eligible: false; reason: "no_verified_email" | "disposable_email"; fingerprints: [] };

/**
 * What the free analysis is tied to for an account: all its verified
 * addresses (a second address on the account can't be used to get another
 * one later, and an address used by any account is used for all).
 */
export async function trialIdentity(
  verifiedEmails: string[],
  key: Uint8Array,
): Promise<TrialIdentity> {
  const canonical = [
    ...new Set(verifiedEmails.map(canonicalEmail).filter((e): e is string => e !== null)),
  ];
  if (canonical.length === 0) {
    return { eligible: false, reason: "no_verified_email", fingerprints: [] };
  }
  const usable = canonical.filter((e) => !isDisposable(e));
  if (usable.length === 0) {
    return { eligible: false, reason: "disposable_email", fingerprints: [] };
  }
  // Throwaway addresses on the account still count as "used" afterwards.
  const fingerprints = await Promise.all(canonical.map((e) => emailFingerprint(e, key)));
  return { eligible: true, fingerprints: [...new Set(fingerprints)].sort() };
}
