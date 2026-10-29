// Which websites count as official for a country. A procedural claim is
// shown as "Official information verified" only when its passage is found
// on one of these. Everything else can at best be "General information".
//
// Morocco has a reviewed list (V1 coverage priority). Other countries fall
// back to government domain patterns, which only ever say "official" for
// sites whose domain is reserved for government bodies. Nothing defaults
// to Morocco.

/** Reviewed: Moroccan public institutions outside *.gov.ma. */
const MOROCCO = [
  "gov.ma",
  "maroc.ma",
  "idarati.ma",
  "chikaya.ma",
  "acaps.ma",
  "bkam.ma",
  "ammc.ma",
  "cndp.ma",
  "narsa.ma",
  "anrt.ma",
  "cspj.ma",
  "courdecassation.ma",
  "mediateur.ma",
];

const BY_COUNTRY: Record<string, string[]> = {
  MA: MOROCCO,
  // Western Sahara (IANA "EH") is treated as Morocco by the app.
  EH: MOROCCO,
  FR: ["gouv.fr", "service-public.fr", "legifrance.gouv.fr"],
  BE: ["belgium.be", "fgov.be", "just.fgov.be"],
  CH: ["admin.ch", "ch.ch"],
  CA: ["gc.ca", "canada.ca"],
  GB: ["gov.uk", "police.uk", "nhs.uk"],
  US: ["gov", "usa.gov"],
  ES: ["gob.es"],
  DE: ["bund.de"],
  NZ: ["govt.nz"],
};

/** Suffixes reserved for government bodies, by country code. */
const GOVERNMENT_PATTERNS = (country: string) => {
  const cc = country.toLowerCase();
  return [`gov.${cc}`, `gouv.${cc}`, `gob.${cc}`, `go.${cc}`, `gv.${cc}`, `govt.${cc}`];
};

const matches = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

/** True when `host` is an official site for `country`'s jurisdiction. */
export function isOfficialDomain(host: string, country: string | null) {
  if (!country) return false;
  const h = host.toLowerCase().replace(/\.$/, "");
  const listed = BY_COUNTRY[country.toUpperCase()] ?? [];
  return [...listed, ...GOVERNMENT_PATTERNS(country)].some((d) =>
    matches(h, d),
  );
}

/** Domains to steer the search towards, best first. */
export function preferredDomains(country: string): string[] {
  return BY_COUNTRY[country.toUpperCase()] ?? GOVERNMENT_PATTERNS(country);
}
