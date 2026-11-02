import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

import { dispatch, matchRoute, ROUTES } from "@/server/router";

const ROOT = join(import.meta.dirname, "routes/api");

function routeFiles(): string[] {
  return readdirSync(ROOT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) =>
      relative(ROOT, join(entry.parentPath, entry.name)).replace(/\.ts$/, ""),
    );
}

describe("API router", () => {
  it("has every handler file in its table, and nothing else", () => {
    assert.deepEqual(Object.keys(ROUTES).sort(), routeFiles().sort());
  });

  it("gives every route at least one method", () => {
    for (const [pattern, route] of Object.entries(ROUTES)) {
      assert.ok(Object.keys(route).length > 0, pattern);
    }
  });

  it("prefers an exact path over a [param] one", () => {
    assert.equal(matchRoute("incidents/analysis")?.route, ROUTES["incidents/analysis"]);
    assert.equal(matchRoute("incidents/statuses")?.route, ROUTES["incidents/statuses"]);
    assert.equal(matchRoute("incidents/abc")?.route, ROUTES["incidents/[id]"]);
  });

  it("reads the params of nested routes", () => {
    const match = matchRoute("incidents/abc/evidence/def");
    assert.equal(match?.route, ROUTES["incidents/[id]/evidence/[evidenceId]"]);
    assert.deepEqual(match?.params, { id: "abc", evidenceId: "def" });
  });

  it("doesn't match unknown paths or empty params", () => {
    assert.equal(matchRoute("nope"), null);
    assert.equal(matchRoute("incidents/abc/nope"), null);
    assert.equal(matchRoute("incidents//uploads"), null);
    assert.equal(matchRoute("constructor"), null);
  });

  it("answers 404 for unknown paths and undecodable ones", async () => {
    for (const path of ["nope", "incidents/%E0%A4%A"]) {
      const response = await dispatch(new Request(`https://x.test/api/${path}`));
      assert.equal(response.status, 404);
    }
  });

  it("answers 405 with Allow for a method the route doesn't have", async () => {
    const response = await dispatch(
      new Request("https://x.test/api/billing/catalog", { method: "DELETE" }),
    );
    assert.equal(response.status, 405);
    assert.ok(response.headers.get("Allow")?.includes("GET"));
  });

  it("ignores a trailing slash", async () => {
    const response = await dispatch(
      new Request("https://x.test/api/billing/catalog/", { method: "DELETE" }),
    );
    assert.equal(response.status, 405);
  });
});
