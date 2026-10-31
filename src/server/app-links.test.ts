/// <reference types="node" />
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { openLink, openPage } from "@/server/app-links";

// Email buttons that open the app: an https link to /open, only for the
// screens notifications may open, then the app's own link.

const ID = "11111111-2222-4333-8444-555555555555";
const saved = {
  APP_LINKS_URL: process.env.APP_LINKS_URL,
  API_ORIGIN: process.env.API_ORIGIN,
};
afterEach(() => {
  process.env.APP_LINKS_URL = saved.APP_LINKS_URL;
  process.env.API_ORIGIN = saved.API_ORIGIN;
});

const page = (
  to: string,
  ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)",
  l = "en",
) =>
  openPage(
    new URL(`https://app.test/open?to=${encodeURIComponent(to)}&l=${l}`),
    ua,
  );

describe("app links", () => {
  it("builds an https link to /open, only for allowed screens", () => {
    process.env.APP_LINKS_URL = "https://app.test/";
    assert.equal(
      openLink(`/incident/${ID}/report`, "fr"),
      `https://app.test/open?to=${encodeURIComponent(`/incident/${ID}/report`)}&l=fr`,
    );
    assert.equal(openLink("/sign-in", "fr"), null);
    assert.equal(openLink("https://evil.example", "fr"), null);
    delete process.env.APP_LINKS_URL;
    delete process.env.API_ORIGIN;
    assert.equal(openLink(`/incident/${ID}/report`, "fr"), null);
  });

  it("opens the app on that screen: its link on iPhone, Chrome's intent link on Android", async () => {
    const ios = await page(`/incident/${ID}/report`).text();
    assert.ok(ios.includes(`chameleonaiapp://incident/${ID}/report`));
    const android = await page(
      `/incident/${ID}/guidance`,
      "Mozilla/5.0 (Linux; Android 15) Chrome/140",
    ).text();
    assert.ok(
      android.includes(
        `intent://incident/${ID}/guidance#Intent;scheme=chameleonaiapp;package=com.houcineexpo.chameleonaiapp;end`,
      ),
    );
  });

  it("speaks the person's language, right to left for Arabic", async () => {
    const html = await page(`/incident/${ID}/report`, undefined, "ary").text();
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(html.includes("حلّ فـ Chameleon AI"));
  });

  it("refuses anything else", async () => {
    for (const to of [
      "/sign-in",
      "javascript:alert(1)",
      `/incident/${ID}/report?x=1`,
      "https://evil.example",
    ]) {
      assert.equal(page(to).status, 404, to);
    }
  });
});
