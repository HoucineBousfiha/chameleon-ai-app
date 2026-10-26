// Every number the Bloom splash uses. Same values as design/splash/bloom-splash.html
// and BLOOM-SPEC.md. Colours live in the theme (src/theme/brand-palette.js).

import type { LaunchFlow } from "@/lib/launch/launch-flow";

// The native splash draws the mark at this size, centred (app.json imageWidth 200,
// and the mark fills 90% of splash-icon.png). The first JS frame must match it.
export const MARK_SIZE = 180;

// Points per shape. Facets and blobs share this count so they can morph point by point.
export const MORPH_POINTS = 120;

// [cx, cy, radius] per facet: cx/cy as fractions of the screen width/height,
// radius as a fraction of the screen width. Index = facet index in chameleon-mark.ts.
export const BLOB_TARGETS: Record<
  LaunchFlow,
  readonly (readonly [number, number, number])[]
> = {
  first: [
    [0.02, 0.1, 0.46], // back top → top-left
    [0.62, -0.04, 0.34], // crown → top
    [1.04, 0.24, 0.38], // brow → right upper
    [1.06, 0.58, 0.3], // snout → right middle
    [0.9, 1.0, 0.46], // jaw → bottom-right
    [0.04, 0.93, 0.44], // back bottom → bottom-left
  ],
  // Home: hug the edges and stay fainter so cards stay easy to read.
  home: [
    [-0.04, 0.03, 0.4],
    [0.6, -0.08, 0.3],
    [1.06, 0.2, 0.34],
    [1.1, 0.62, 0.26],
    [0.92, 1.02, 0.42],
    [-0.06, 0.7, 0.3],
  ],
};

// Multiplies the blob opacity per flow.
export const FLOW_OPACITY: Record<LaunchFlow, number> = { first: 1, home: 0.6 };

// Timeline in ms from the first JS frame.
export const BLOOM_TIMELINE = {
  // Facets leave in this order (by facet index), each 70 ms after the previous one.
  facetOrder: [1, 2, 3, 4, 5, 0],
  facetStart: 400,
  facetStagger: 70,
  facetDuration: 1450,

  pupilLiftStart: 300,
  pupilLiftDuration: 700,
  pupilLiftAmount: 0.15,

  pupilFlightStart: 900,
  pupilFlightDuration: 750,
  // At this point the flying pupil hides and the lockup's own pupil shows.
  pupilHandOff: 1650,

  lockupFacetStart: 1500,
  lockupFacetStagger: 55,
  lockupFacetDuration: 520,
  lockupOvershoot: 1.4,

  wordmarkStart: 1800,
  wordmarkDuration: 600,
  wordmarkRise: 6,

  contentStart: 1950,
  contentStagger: 70,
  contentDuration: 650,
  contentRise: 16,

  // Reduce Motion: shapes appear in place and the splash cross-fades out.
  reducedMotionFade: 250,
} as const;

// The last facet finishes blooming here; from then on the shapes only drift.
export const BLOOM_END =
  BLOOM_TIMELINE.facetStart +
  (BLOOM_TIMELINE.facetOrder.length - 1) * BLOOM_TIMELINE.facetStagger +
  BLOOM_TIMELINE.facetDuration;

// Content uses up to this many reveal slots; the intro clock stops after the last one.
export const MAX_REVEAL_SLOTS = 10;
export const INTRO_END =
  BLOOM_TIMELINE.contentStart +
  MAX_REVEAL_SLOTS * BLOOM_TIMELINE.contentStagger +
  BLOOM_TIMELINE.contentDuration;

// The intro clock value meaning "no intro is playing": everything is at rest.
export const INTRO_DONE = 1e9;
