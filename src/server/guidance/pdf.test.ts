/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pdfText } from "@/server/guidance/pdf-text";
import { claimStatus, type FetchedPage } from "@/server/guidance/verify";

// Official PDFs are searched like pages: a passage found in one verifies a
// claim; one not found leaves it "requires confirmation" (extracted text can
// split passages), never hides it.

/** A one-page PDF with these lines of text (Helvetica). */
function makePdf(lines: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = `BT /F1 11 Tf 40 760 Td 14 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}

const LINES = [
  "Ministere de l'Interieur - Guide du citoyen",
  "En cas d'accident de la circulation, le conducteur doit declarer le sinistre",
  "a son assureur dans un delai de 5 jours ouvrables a compter de sa survenance.",
  "Le constat amiable doit etre signe par les deux conducteurs sur les lieux.",
  "Les services de police peuvent etre joints en composant le numero 19.",
];

describe("official PDFs", () => {
  it("reads the text of a PDF", async () => {
    const text = await pdfText(makePdf(LINES));
    assert.ok(text);
    assert.match(text, /delai de 5 jours ouvrables/);
  });

  it("gives up on a PDF with too little text (a scan) or that isn't one", async () => {
    assert.equal(await pdfText(makePdf(["Page 1"])), null);
    assert.equal(await pdfText(new TextEncoder().encode("not a pdf at all")), null);
  });

  it("verifies a claim found in an official PDF, and only asks to confirm one it can't find", async () => {
    const text = (await pdfText(makePdf(LINES)))!;
    const page: FetchedPage = { ok: true, url: "https://www.interieur.gov.ma/guide.pdf", text, pdf: true };
    const found = {
      statement: "Declare the accident to your insurer within 5 working days.",
      quote: "declarer le sinistre a son assureur dans un delai de 5 jours ouvrables",
    };
    assert.equal(claimStatus(found, page, true).status, "verified");
    const missing = {
      statement: "File a police report within 3 days.",
      quote: "deposer une plainte dans un delai de 3 jours",
    };
    assert.equal(claimStatus(missing, page, true).status, "requires_confirmation");
    // The same miss on a web page means the page doesn't say it.
    assert.equal(claimStatus(missing, { ...page, pdf: false }, true).status, "could_not_verify");
  });
});
