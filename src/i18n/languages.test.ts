/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { availableLanguages } from "@/i18n/languages";

// Darija is offered only in Morocco; English, French and MSA everywhere.

describe("available languages", () => {
  it("lists all four in Morocco", () => {
    assert.deepEqual(availableLanguages("MA"), ["en", "fr", "ar", "ary"]);
  });

  it("leaves Darija out elsewhere", () => {
    assert.deepEqual(availableLanguages("FR"), ["en", "fr", "ar"]);
    assert.deepEqual(availableLanguages(null), ["en", "fr", "ar"]);
  });

  it("keeps Darija listed while it's the language in use", () => {
    assert.deepEqual(availableLanguages("FR", "ary"), [
      "en",
      "fr",
      "ar",
      "ary",
    ]);
  });
});
