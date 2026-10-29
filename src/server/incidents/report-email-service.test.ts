/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { en } from "@/i18n/locales/en";
import { renderReportHtml } from "@/lib/reports/pdf/template";
import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import type { OutgoingEmail } from "@/server/email/resend";
import { reportEmail } from "@/server/email/report-email";
import {
  DAILY_LIMIT,
  sendReportByEmail,
  type EmailDeps,
} from "@/server/incidents/report-email-service";
import {
  NOW,
  direct,
  evidenceItem,
  fakeAi,
  modelAnswer,
  serviceDeps,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";

const ALICE = "user_alice";
const PDF = Buffer.from("%PDF-1.7\n%fake report\n").toString("base64");

async function setup(language: "en" | "ar" = "en") {
  const deps = serviceDeps();
  const request = submission([evidenceItem("video")], { language });
  const version = await submitAndStart(deps, ALICE, request);
  await runAnalysisPipeline(
    { userId: ALICE, incidentId: request.incidentId, version },
    direct,
    fakeAi(deps.store, () =>
      modelAnswer({
        observations: [
          {
            id: "a",
            description: "A white van touches a grey car.",
            modality: "visual",
            basis: "observed",
            evidenceRef: "E1",
            startSec: 4,
            endSec: 6,
            visibleText: null,
            quote: null,
            uncertainty: null,
            keyMoment: true,
          },
        ],
      }),
    ),
  );
  const sent: OutgoingEmail[] = [];
  const email: EmailDeps = {
    store: deps.store,
    mailer: {
      async send(message) {
        sent.push(message);
        return { id: `re_${sent.length}` };
      },
    },
    accountEmail: async (userId) =>
      userId === ALICE ? "alice@example.com" : null,
    assetsEndpoint: "https://ik.test/app",
    now: () => NOW,
    newId: () => crypto.randomUUID(),
  };
  return { deps, request, email, sent };
}

const body = (to: string) => ({
  to,
  pdfBase64: PDF,
  fileName: "Chameleon-AI-report.pdf",
});

describe("emailing a report", () => {
  it("sends the stored report to the owner, with the PDF attached", async () => {
    const { request, email, sent, deps } = await setup();
    const result = await sendReportByEmail(
      email,
      ALICE,
      request.incidentId,
      body("self"),
    );
    assert.deepEqual(result, {
      status: 200,
      body: { status: "sent", to: "alice@example.com" },
    });
    assert.equal(sent[0].to, "alice@example.com");
    assert.equal(sent[0].replyTo, undefined);
    assert.equal(sent[0].attachments?.[0].content, PDF);
    // Built from the stored report, not from anything the app sent.
    assert.match(sent[0].html, /A white van and a grey car/);
    assert.equal(deps.store.emails.length, 1);
    assert.equal(deps.store.emails[0].recipientDomain, "example.com");
  });

  it("names the sender and routes replies to them when shared", async () => {
    const { request, email, sent } = await setup();
    await sendReportByEmail(
      email,
      ALICE,
      request.incidentId,
      body("Lawyer@Firm.ma"),
    );
    assert.equal(sent[0].to, "lawyer@firm.ma");
    assert.equal(sent[0].replyTo, "alice@example.com");
    assert.match(sent[0].html, /alice@example\.com shared an incident report/);
  });

  it("refuses other people, missing reports, fake PDFs and bad addresses", async () => {
    const { request, email, sent } = await setup();
    assert.equal(
      (
        await sendReportByEmail(
          email,
          "user_mallory",
          request.incidentId,
          body("self"),
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await sendReportByEmail(email, ALICE, request.incidentId, {
          ...body("self"),
          pdfBase64: Buffer.from("<html>spam</html>").toString("base64"),
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await sendReportByEmail(
          email,
          ALICE,
          request.incidentId,
          body("not-an-email"),
        )
      ).status,
      422,
    );
    assert.equal(
      (
        await sendReportByEmail(email, ALICE, request.incidentId, {
          ...body("self"),
          fileName: "../x.exe",
        })
      ).status,
      400,
    );
    const other = serviceDeps();
    const fresh = submission([evidenceItem("video")]);
    await submitAndStart(other, ALICE, fresh);
    assert.equal(
      (
        await sendReportByEmail(
          { ...email, store: other.store },
          ALICE,
          fresh.incidentId,
          body("self"),
        )
      ).status,
      409,
    );
    assert.equal(sent.length, 0);
  });

  it("stops after the daily limit", async () => {
    const { request, email, sent } = await setup();
    for (let i = 0; i < DAILY_LIMIT; i++) {
      assert.equal(
        (
          await sendReportByEmail(
            email,
            ALICE,
            request.incidentId,
            body("self"),
          )
        ).status,
        200,
      );
    }
    const blocked = await sendReportByEmail(
      email,
      ALICE,
      request.incidentId,
      body("self"),
    );
    assert.deepEqual(blocked, { status: 429, body: { error: "rate_limited" } });
    assert.equal(sent.length, DAILY_LIMIT);
  });

  it("doesn't count an email that failed to send", async () => {
    const { request, email, deps } = await setup();
    const failing = {
      ...email,
      mailer: { send: async () => Promise.reject(new Error("down")) },
    };
    const result = await sendReportByEmail(
      failing,
      ALICE,
      request.incidentId,
      body("self"),
    );
    assert.equal(result.status, 502);
    assert.equal(deps.store.emails.length, 0);
  });
});

describe("report documents", () => {
  it("email: in the report's language and direction, with the hosted logo", async () => {
    const { deps, request } = await setup("ar");
    const report = (await deps.store.latestReport(request.incidentId))!.content;
    const mail = reportEmail({
      report,
      senderEmail: null,
      assetsEndpoint: "https://ik.test/app",
    });
    assert.match(mail.html, /dir="rtl"/);
    assert.match(mail.subject, /^تقرير حادث/);
    assert.match(
      mail.html,
      /https:\/\/ik\.test\/app\/app-assets\/brand\/chameleon-horizontal-white\.svg\?tr=f-png/,
    );
    assert.match(mail.text, /A white van and a grey car/);
  });

  it("PDF: every section, the frames, fingerprints, and no guidance", async () => {
    const { deps, request } = await setup();
    const report = (await deps.store.latestReport(request.incidentId))!.content;
    // A t() that reads the English strings, like i18next would.
    const t = ((key: string, vars: Record<string, unknown> = {}) => {
      const value = key
        .split(".")
        .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], en);
      return String(value ?? key).replace(/\{\{(\w+)\}\}/g, (_, k) =>
        String(vars[k] ?? ""),
      );
    }) as never;
    const html = renderReportHtml({
      report,
      t,
      language: "en",
      incidentId: request.incidentId,
      occurredAt: request.occurredAt,
      city: "Casablanca",
      files: [
        {
          id: request.evidence[0].id,
          sha256: request.evidence[0].sha256,
          sizeBytes: 1_000_000,
        },
      ],
      images: { O1: "data:image/jpeg;base64,AAAA" },
      exportedAt: NOW,
    });
    for (const text of [
      "AI incident report",
      "What we found",
      "Key moments",
      "A white van touches a grey car.",
      "Evidence and integrity",
      request.evidence[0].sha256,
      "data:image/jpeg;base64,AAAA",
      "Casablanca",
    ]) {
      assert.ok(html.includes(text), text);
    }
    assert.ok(!/next steps|recommended|authorit/i.test(html));
    assert.ok(!html.includes("{{"), "every placeholder filled");
  });
});
