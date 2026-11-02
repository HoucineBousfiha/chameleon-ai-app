import assert from "node:assert/strict";
import { test } from "node:test";

import { parsePersonalized, parsePersonalizeRequest } from "@/lib/onboarding/model";

const answer = {
  headline: "Ready for the road",
  mirror: "You think about accidents, and knowing what to do first.",
  plan: [
    { feature: "emergency", title: "Call for help", detail: "Your numbers are one tap away." },
    { feature: "record", title: "Film the scene", detail: "One tap, before anything moves." },
    { feature: "report", title: "Ask for a report", detail: "Facts and guesses kept apart." },
  ],
  practice: {
    observed: ["A dented door", "A second car close behind"],
    possible: "The other car may have braked late.",
    question: "Did anyone see it?",
    ifYes: "A witness saw it.",
    ifNo: "No witness is known.",
  },
};

test("only the fixed answers get through", () => {
  const ok = { worries: ["scam"], hardest: "proof", history: "never", language: "fr", country: "fr" };
  assert.deepEqual(parsePersonalizeRequest(ok), { ...ok, country: "FR" });
  assert.equal(parsePersonalizeRequest({ ...ok, worries: ["my neighbour hit me"] }), null);
  assert.equal(parsePersonalizeRequest({ ...ok, worries: [] }), null);
  assert.equal(parsePersonalizeRequest({ ...ok, hardest: "free text" }), null);
  assert.equal(parsePersonalizeRequest({ ...ok, language: "de" }), null);
});

test("a well-formed answer is kept", () => {
  assert.equal(parsePersonalized(answer)?.plan.length, 3);
});

test("digits and links in any script are refused", () => {
  assert.equal(parsePersonalized({ ...answer, headline: "Call 112" }), null);
  assert.equal(parsePersonalized({ ...answer, headline: "اتصل ب ١١٢" }), null);
  assert.equal(parsePersonalized({ ...answer, mirror: "See www.example.org" }), null);
});

test("a plan needs three different features the app has", () => {
  const twice = answer.plan.map((p) => ({ ...p, feature: "record" }));
  assert.equal(parsePersonalized({ ...answer, plan: twice }), null);
  const invented = [{ ...answer.plan[0], feature: "call_lawyer" }, ...answer.plan.slice(1)];
  assert.equal(parsePersonalized({ ...answer, plan: invented }), null);
});
