import { getDocumentProxy } from "unpdf";

// The text of an official PDF (gazettes, ministry guides), to look for a
// claimed passage in it. Like a web page, it's untrusted input: it's only
// searched, never shown to the AI. Big or slow documents are given up on
// (the claim then needs confirmation, with its link); a scanned PDF has no
// text to search.

export const MAX_PDF_BYTES = 10_000_000;
const MAX_PAGES = 80;
const TIMEOUT_MS = 20_000;
/** Less text than this: a scan or a form, nothing to search. */
const MIN_TEXT_CHARS = 200;

export async function pdfText(bytes: Uint8Array): Promise<string | null> {
  if (bytes.byteLength > MAX_PDF_BYTES) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  try {
    return await Promise.race([extract(bytes), timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function extract(bytes: Uint8Array): Promise<string | null> {
  const pdf = await getDocumentProxy(bytes);
  try {
    const parts: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) parts.push(item.str);
      }
      page.cleanup();
    }
    // NFKC folds Arabic presentation forms (how many PDFs store letters)
    // back into ordinary letters, so passages can match.
    const text = parts.join(" ").normalize("NFKC").replace(/\s+/g, " ").trim();
    return text.length >= MIN_TEXT_CHARS ? text : null;
  } finally {
    await pdf.cleanup();
  }
}
