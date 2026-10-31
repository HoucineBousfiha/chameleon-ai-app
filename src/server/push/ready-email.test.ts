/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { EmailError, type OutgoingEmail } from "@/server/email/resend";
import { READY_EMAIL_KINDS, readyEmail } from "@/server/email/ready-email";
import { emailIfUnreached, type ReadyEmailDeps } from "@/server/push/ready-email-service";
import { evidenceItem, serviceDeps, submission, submitAndStart } from "@/server/testing/fixtures";

// The "report ready" email: only when no notification reached a device,
// only to the incident's owner at their verified address, never when they
// turned it off, and never with anything about the incident in it.

const ALICE = "user_alice";
const MALLORY = "user_mallory";

async function setup(options: { enabled?: boolean; email?: string | null; description?: string } = {}) {
  const deps = serviceDeps();
  const request = submission([evidenceItem("photo")], {
    language: "fr",
    description: options.description ?? "Collision rue Atlas avec un taxi rouge",
  });
  await submitAndStart(deps, ALICE, request);
  const sent: OutgoingEmail[] = [];
  const email: ReadyEmailDeps = {
    store: deps.store,
    readyEmailsEnabled: async () => options.enabled ?? true,
    accountEmail: async (userId) => (userId === ALICE ? (options.email === undefined ? "alice@example.com" : options.email) : null),
    mailer: {
      async send(message) {
        sent.push(message);
        return { id: "email_1" };
      },
    },
    assetsEndpoint: "https://ik.test/app",
    openLink: (path, language) => `https://app.test/open?to=${encodeURIComponent(path)}&l=${language}`,
  };
  return { email, sent, incidentId: request.incidentId };
}

const ask = (incidentId: string, extra: Partial<Parameters<typeof emailIfUnreached>[1]> = {}) => ({
  userId: ALICE,
  kind: "report_ready" as const,
  incidentId,
  sent: 0,
  idempotencyKey: "ready-email-evt_1",
  ...extra,
});

describe("report ready email", () => {
  it("emails the owner, in the incident's language, when no device was reached", async () => {
    const { email, sent, incidentId } = await setup();
    assert.equal(await emailIfUnreached(email, ask(incidentId)), "sent");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "alice@example.com");
    assert.equal(sent[0].subject, "Votre rapport IA est prêt");
    assert.equal(sent[0].idempotencyKey, "ready-email-evt_1");
    // A button that opens this report in the app, in the email's language.
    const link = `https://app.test/open?to=${encodeURIComponent(`/incident/${incidentId}/report`)}&amp;l=fr`;
    assert.ok(sent[0].html.includes(link));
    assert.ok(sent[0].html.includes("Ouvrir mon rapport"));
  });

  it("stays quiet when a notification got through, or for other notifications", async () => {
    const { email, sent, incidentId } = await setup();
    assert.equal(await emailIfUnreached(email, ask(incidentId, { sent: 1 })), "reached_a_device");
    assert.equal(await emailIfUnreached(email, ask(incidentId, { kind: "plan_ready" })), "not_emailed_kind");
    assert.equal(sent.length, 0);
  });

  it("respects the setting and needs a verified address", async () => {
    const off = await setup({ enabled: false });
    assert.equal(await emailIfUnreached(off.email, ask(off.incidentId)), "turned_off");
    const none = await setup({ email: null });
    assert.equal(await emailIfUnreached(none.email, ask(none.incidentId)), "no_verified_email");
    assert.equal(off.sent.length + none.sent.length, 0);
  });

  it("never emails about someone else's incident", async () => {
    const { email, sent, incidentId } = await setup();
    assert.equal(await emailIfUnreached(email, ask(incidentId, { userId: MALLORY })), "incident_gone");
    assert.equal(await emailIfUnreached(email, ask(crypto.randomUUID())), "incident_gone");
    assert.equal(sent.length, 0);
  });

  it("sends to the test inbox when one is set", async () => {
    const { email, sent, incidentId } = await setup();
    const outcome = await emailIfUnreached({ ...email, testRecipient: "dev@example.com" }, ask(incidentId));
    assert.equal(outcome, "sent_to_test_inbox");
    assert.equal(sent[0].to, "dev@example.com");
  });

  it("reports a refusal instead of retrying it, but retries outages", async () => {
    const { email, incidentId } = await setup();
    const failing = (status: number) => ({
      ...email,
      mailer: {
        async send(): Promise<{ id: string }> {
          throw new EmailError(`Resend ${status}`, status);
        },
      },
    });
    assert.equal(await emailIfUnreached(failing(403), ask(incidentId)), "rejected_403");
    await assert.rejects(emailIfUnreached(failing(429), ask(incidentId)), EmailError);
    await assert.rejects(emailIfUnreached(failing(500), ask(incidentId)), EmailError);
  });

  it("says nothing about the incident", async () => {
    const description = "Collision rue Atlas avec un taxi rouge";
    const { email, sent, incidentId } = await setup({ description });
    await emailIfUnreached(email, ask(incidentId));
    const all = `${sent[0].subject}\n${sent[0].html}\n${sent[0].text}`;
    for (const word of ["Atlas", "taxi", "Collision", "Casablanca"]) {
      assert.equal(all.includes(word), false, word);
    }
    // The incident's id appears only inside the link that opens it.
    assert.equal(all.replace(/https:\/\/app\.test\/open\?to=[^"\s&]+/g, "").includes(incidentId), false);
  });

  it("has every text in all four languages, right-to-left for Arabic", () => {
    for (const kind of READY_EMAIL_KINDS) {
      for (const language of ["en", "fr", "ar", "ary"] as const) {
        const message = readyEmail({ kind, language, assetsEndpoint: "https://ik.test", link: null });
        assert.ok(message.subject.length > 0 && message.text.length > 0, `${kind} ${language}`);
        assert.equal(message.html.includes('dir="rtl"'), language === "ar" || language === "ary");
      }
    }
  });
});
