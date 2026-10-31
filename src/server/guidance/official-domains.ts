// Which websites count as official for a jurisdiction, without a list to
// maintain per country. A claim is shown as "Official information verified"
// only when its passage is on a page that passes one of two generic rules:
//
// 1. The domain is reserved for government bodies (gov.<cc>, gouv.<cc>,
//    gob.<cc>, go.<cc>, gv.<cc>, govt.<cc>, gc.ca…, and .gov for the US).
// 2. The search identified the publisher as a public body (government,
//    regulator, public institution, court or official legal database) and
//    the site is on that country's own domain (bkam.ma, service-public.fr,
//    bund.de) but not a commercial second level (example.co.ma), or on
//    .int, reserved for treaty organisations (a regional central bank such
//    as beac.int). A national domain alone is never enough: it also takes
//    the publisher check, where banks, insurers and other companies are
//    always "secondary" (research.ts), so a commercial site stays "general".
//
// Everything else can at best be "General information". Nothing defaults
// to Morocco or any other country.

export const PUBLISHER_TYPES = [
  "government",
  "regulator",
  "public_institution",
  "court_or_legal_database",
  "secondary",
] as const;
export type PublisherType = (typeof PUBLISHER_TYPES)[number];

/** Codes the app treats as another country's jurisdiction. */
const SAME_AS: Record<string, string> = {
  // Western Sahara (IANA "EH") is treated as Morocco by the app.
  EH: "MA",
};

/** Country codes whose national domain isn't the ISO code. */
const NATIONAL_TLD: Record<string, string[]> = {
  GB: ["uk"],
  US: ["us", "gov", "mil"],
};

const matches = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

const clean = (host: string) => host.toLowerCase().replace(/\.$/, "");

function code(country: string) {
  const upper = country.toUpperCase();
  return SAME_AS[upper] ?? upper;
}

/** Suffixes reserved for government bodies in that country. */
export function governmentDomains(country: string): string[] {
  const c = code(country);
  const cc = c === "GB" ? "uk" : c.toLowerCase();
  const reserved = [
    `gov.${cc}`,
    `gouv.${cc}`,
    `gob.${cc}`,
    `go.${cc}`,
    `gv.${cc}`,
    `govt.${cc}`,
    `gc.${cc}`,
  ];
  // US federal and state bodies (ca.gov, dmv.ca.gov) use .gov itself.
  return c === "US" ? [...reserved, "gov", "mil"] : reserved;
}

/** Second-level labels sold to companies and others (example.co.ma). */
const COMMERCIAL = ["co", "com", "net", "org", "biz", "info", "ltd", "plc"];

function nationalDomain(host: string, country: string) {
  const c = code(country);
  const tlds = NATIONAL_TLD[c] ?? [c.toLowerCase()];
  return tlds.some(
    (tld) =>
      host.endsWith(`.${tld}`) &&
      !COMMERCIAL.some((label) => host.endsWith(`.${label}.${tld}`)),
  );
}

/** True when `host` is an official site for `country`'s jurisdiction. */
export function isOfficialDomain(
  host: string,
  country: string | null,
  publisher: PublisherType | null = null,
) {
  if (!country) return false;
  const h = clean(host);
  if (governmentDomains(country).some((d) => matches(h, d))) return true;
  return (
    publisher !== null &&
    publisher !== "secondary" &&
    (nationalDomain(h, country) || h.endsWith(".int"))
  );
}
