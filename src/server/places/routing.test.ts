/// <reference types="node" />
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import type { Place } from "@/lib/guidance/model";
import { searchPlaces, type PlacesProvider } from "@/server/places/provider";
import { osrmRouting, type RoutingProvider } from "@/server/places/routing";

// Travel times next to nearby places: from a routing provider only, one
// request for all of them, and nothing shown (never guessed) when it fails.

const origin = { latitude: 33.5731, longitude: -7.5898 };

function place(id: string, distanceM: number): Place {
  return {
    id,
    provider: "osm",
    name: `Police ${id}`,
    address: null,
    category: "police",
    latitude: origin.latitude + distanceM / 111_000,
    longitude: origin.longitude,
    distanceM,
    phone: null,
    website: null,
    hours: { kind: "unknown" },
    emergency: false,
    providerUrl: null,
    retrievedAt: "2026-10-30T12:00:00.000Z",
  };
}

const provider: PlacesProvider = {
  name: "osm",
  attribution: "© OpenStreetMap contributors",
  search: async () => [place("a", 800), place("b", 2400)],
  geocode: async () => [],
};

const request = { category: "police" as const, ...origin, radiusM: 5000, language: "fr", country: "MA" };
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("travel times", () => {
  it("adds a time by car to each place, in one request", async () => {
    let calls = 0;
    const routing: RoutingProvider = {
      async drivingSeconds(_from, to) {
        calls++;
        return to.map((_, i) => (i === 0 ? 180 : null));
      },
    };
    const result = await searchPlaces(provider, request, routing);
    assert.equal(calls, 1);
    assert.equal(result.places.find((p) => p.id === "a")?.drivingS, 180);
    assert.equal(result.places.find((p) => p.id === "b")?.drivingS, null);
  });

  it("shows distances only when routing fails or isn't set up", async () => {
    const failing: RoutingProvider = {
      drivingSeconds: async () => {
        throw new Error("down");
      },
    };
    for (const routing of [failing, null]) {
      const result = await searchPlaces(provider, request, routing);
      assert.equal(result.places.length, 2);
      assert.ok(result.places.every((p) => p.drivingS == null));
    }
  });

  it("reads OSRM's table, skipping the origin and absurd values", async () => {
    let url = "";
    globalThis.fetch = (async (input: string) => {
      url = String(input);
      return Response.json({ code: "Ok", durations: [[0, 312.4, null, 99_999]] });
    }) as typeof fetch;
    const seconds = await osrmRouting("https://osrm.test/").drivingSeconds(origin, [
      { latitude: 33.58, longitude: -7.6 },
      { latitude: 33.59, longitude: -7.61 },
      { latitude: 33.6, longitude: -7.62 },
    ]);
    assert.deepEqual(seconds, [312, null, null]);
    assert.match(url, /^https:\/\/osrm\.test\/table\/v1\/driving\/-7\.58980,33\.57310;/);
    assert.match(url, /sources=0&annotations=duration$/);
  });
});
