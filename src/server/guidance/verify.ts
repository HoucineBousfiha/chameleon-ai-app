import type {
  Claim,
  ClaimKind,
  ClaimStatus,
  SourceRecord,
} from "@/lib/guidance/model";
import { normalizeText } from "@/lib/guidance/safety";
import { isOfficialDomain } from "@/server/guidance/official-domains";
import { MAX_PDF_BYTES, pdfText } from "@/server/guidance/pdf-text";

// Checks a researched claim against the page it cites, in code, never with
// a model. Pages are untrusted input: they are only fetched and searched
// for the claimed passage. Their text never reaches the AI, so nothing
// written on a page can change what the app does.
//
// A claim is "verified" only if its exact passage (after normalising
// spaces, case and accents) is on the page, the page is an official site
// of the jurisdiction, and every number in the claim is in the passage
// (a deadline must come from the source, not the model).

const FETCH_TIMEOUT_MS = 15_000;
const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 3;
const MIN_QUOTE_WORDS = 5;

export type RawClaim = {
  kind: ClaimKind;
  statement: string;
  quote: string;
  url: string;
  title: string | null;
  publisher: string | null;
};

/** https only, a real host name, no credentials, no local addresses. */
export function safeUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":") ||
    host === "localhost" ||
    /\.(local|localhost|internal|lan|home|test|invalid)$/.test(host) ||
    value.length > 2000
  ) {
    return null;
  }
  url.hash = "";
  [...url.searchParams.keys()]
    .filter((k) => k.startsWith("utm_"))
    .forEach((k) => url.searchParams.delete(k));
  return url;
}

export type FetchedPage =
  /** `pdf`: text extracted from a PDF (its layout can split passages). */
  | { ok: true; url: string; text: string; pdf?: boolean }
  | { ok: false; issue: "unavailable" | "unreadable" };

export type PageFetcher = (url: URL) => Promise<FetchedPage>;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  laquo: "«",
  raquo: "»",
};

/** Visible text of an HTML page (scripts, styles and tags removed). */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|template|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)),
    )
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

/** Fetches a page over https, following a few checked redirects. */
export const fetchPage: PageFetcher = async (start) => {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        headers: {
          "User-Agent": "ChameleonAI-SourceCheck/1.0 (+https://chameleon.ai)",
          Accept: "text/html,application/xhtml+xml,application/pdf",
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      return { ok: false, issue: "unavailable" };
    }
    if (response.status >= 300 && response.status < 400) {
      const next = safeUrl(
        new URL(response.headers.get("location") ?? "", url).toString(),
      );
      if (!next) return { ok: false, issue: "unavailable" };
      url = next;
      continue;
    }
    if (!response.ok) return { ok: false, issue: "unavailable" };
    const type = response.headers.get("content-type") ?? "";
    const length = Number(response.headers.get("content-length") ?? 0);
    // Official PDFs (gazettes, guides): their text is searched like a page.
    if (/application\/pdf/i.test(type) || /\.pdf$/i.test(url.pathname)) {
      if (length > MAX_PDF_BYTES) return { ok: false, issue: "unreadable" };
      const bytes = await response
        .arrayBuffer()
        .then((b) => new Uint8Array(b))
        .catch(() => null);
      if (!bytes) return { ok: false, issue: "unavailable" };
      const text = await pdfText(bytes);
      return text
        ? { ok: true, url: url.toString(), text, pdf: true }
        : { ok: false, issue: "unreadable" };
    }
    // Other files can't be searched: the claim is shown as needing
    // confirmation, with its link.
    if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) {
      return { ok: false, issue: "unreadable" };
    }
    if (length > MAX_BYTES) return { ok: false, issue: "unreadable" };
    const body = await response.text().catch(() => null);
    if (body === null) return { ok: false, issue: "unavailable" };
    return {
      ok: true,
      url: url.toString(),
      text: htmlToText(body.slice(0, MAX_BYTES)),
    };
  }
  return { ok: false, issue: "unavailable" };
};

/** Normalised for matching: case, accents, quotes, punctuation, digits. */
export function matchable(text: string) {
  return normalizeText(text)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every number in the claim must be in the passage it relies on. */
export function numbersSupported(statement: string, quote: string) {
  const numbers = (s: string) => matchable(s).match(/\d+/g) ?? [];
  const inQuote = new Set(numbers(quote));
  return numbers(statement).every((n) => inQuote.has(n));
}

/**
 * The passage is on the page. A quote shortened with "…" must have every
 * part on the page, in that order (each part at least three words).
 */
export function quoteOnPage(quote: string, pageText: string) {
  const parts = quote
    .split(/\.{3}|…|\[…\]|\[\.\.\.\]/)
    .map(matchable)
    .filter(Boolean);
  const words = parts.reduce((n, p) => n + p.split(" ").length, 0);
  if (words < MIN_QUOTE_WORDS || parts.some((p) => p.split(" ").length < 3)) {
    return false;
  }
  const page = matchable(pageText);
  let from = 0;
  for (const part of parts) {
    const at = page.indexOf(part, from);
    if (at < 0) return false;
    from = at + part.length;
  }
  return true;
}

export function claimStatus(
  claim: Pick<RawClaim, "statement" | "quote">,
  page: FetchedPage,
  official: boolean,
): ClaimStatus {
  if (!page.ok) {
    return page.issue === "unreadable"
      ? "requires_confirmation"
      : "source_unavailable";
  }
  if (
    !quoteOnPage(claim.quote, page.text) ||
    !numbersSupported(claim.statement, claim.quote)
  ) {
    // A PDF's extracted text can break a passage (columns, right-to-left
    // scripts): not finding it there isn't evidence against the claim.
    return page.pdf ? "requires_confirmation" : "could_not_verify";
  }
  return official ? "verified" : "general";
}

/**
 * Checks every claim (each page fetched once) and returns the sources and
 * claims to store. Official deadlines that disagree are both downgraded:
 * the person is told to confirm instead of being given one at random.
 */
export async function verifyClaims(
  raw: RawClaim[],
  context: { country: string; topic: Claim["topic"]; now: Date },
  fetcher: PageFetcher = fetchPage,
): Promise<{ sources: SourceRecord[]; claims: Claim[] }> {
  const pages = new Map<string, FetchedPage>();
  const sources = new Map<string, SourceRecord>();
  const claims: Claim[] = [];

  for (const item of raw) {
    const url = safeUrl(item.url);
    if (!url) continue;
    const key = url.toString();
    if (!pages.has(key)) pages.set(key, await fetcher(url));
    const page = pages.get(key)!;
    const host = url.hostname.toLowerCase();
    const official = isOfficialDomain(host, context.country);
    let source = sources.get(key);
    if (!source) {
      source = {
        id: `s${sources.size + 1}`,
        url: key,
        domain: host.replace(/^www\./, ""),
        title: item.title?.slice(0, 200) ?? null,
        publisher: item.publisher?.slice(0, 120) ?? null,
        official,
        retrievedAt: context.now.toISOString(),
        fetchIssue: page.ok ? null : page.issue,
      };
      sources.set(key, source);
    }
    claims.push({
      id: `${context.topic}.c${claims.length + 1}`,
      sourceId: source.id,
      topic: context.topic,
      kind: item.kind,
      statement: item.statement.slice(0, 400),
      quote: item.quote.slice(0, 600),
      status: claimStatus(item, page, official),
    });
  }

  // Conflicting official deadlines: neither is presented as verified.
  const deadlines = claims.filter(
    (c) => c.kind === "deadline" && c.status === "verified",
  );
  const numbers = new Set(
    deadlines.map((c) => (matchable(c.statement).match(/\d+/g) ?? []).join(",")),
  );
  if (numbers.size > 1) {
    for (const c of deadlines) c.status = "requires_confirmation";
  }

  return { sources: [...sources.values()], claims };
}
