// Shape maths for the Bloom splash: turn each logo facet into a soft blob.
// Ported from design/splash/bloom-splash-handoff/code/bloom-geometry.ts. The
// per-frame functions are worklets and write straight into a Skia path
// builder, so nothing is allocated per frame.

import type { SkPathBuilder } from "@shopify/react-native-skia";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import {
  BLOB_TARGETS,
  MARK_SIZE,
  MORPH_POINTS,
} from "@/components/splash/bloom-config";
import type { LaunchFlow } from "@/lib/launch/launch-flow";

type Point = [number, number];

export type FacetShape = {
  /** Flat [x0, y0, x1, y1, …], MORPH_POINTS points evenly spaced along the outline, in px. */
  points: number[];
  /** Winding direction, so the blob is drawn the same way round. */
  dir: 1 | -1;
  /** Angle of point 0 from the centroid, so point 0 of the blob lines up with it. */
  startAngle: number;
};

export type BlobTarget = {
  cx: number;
  cy: number;
  radius: number;
  seed: number;
};

function parsePolygon(d: string): Point[] {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: Point[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  return out;
}

function resample(points: Point[], count: number): Point[] {
  const seg = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const total = seg.reduce((a, b) => a + b, 0);
  const out: Point[] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (k * total) / count;
    while (acc + seg[i] < target) {
      acc += seg[i];
      i++;
    }
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const f = seg[i] ? (target - acc) / seg[i] : 0;
    out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
  }
  return out;
}

function signedArea(points: Point[]) {
  return (
    points.reduce((s, p, i) => {
      const q = points[(i + 1) % points.length];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2
  );
}

/** Where the splash mark sits: centred in the screen, MARK_SIZE wide, like the native splash. */
export function splashMarkFrame(screenWidth: number, screenHeight: number) {
  const scale = MARK_SIZE / MARK_VIEWBOX;
  const left = (screenWidth - MARK_SIZE) / 2;
  const top = (screenHeight - MARK_SIZE) / 2;
  return {
    left,
    top,
    scale,
    pupil: {
      x: left + MARK_EYE.x * scale,
      y: top + MARK_EYE.y * scale,
      size: 2 * MARK_PUPIL_RADIUS * scale,
    },
  };
}

/** The six facets in screen px, ready to morph. Compute once per screen size. */
export function prepareFacets(
  screenWidth: number,
  screenHeight: number,
): FacetShape[] {
  const { left, top, scale } = splashMarkFrame(screenWidth, screenHeight);
  return MARK_FACETS.map((d) => {
    const points = resample(
      parsePolygon(d).map(([x, y]): Point => [
        left + x * scale,
        top + y * scale,
      ]),
      MORPH_POINTS,
    );
    const centroid = points.reduce<Point>(
      (c, p) => [c[0] + p[0] / points.length, c[1] + p[1] / points.length],
      [0, 0],
    );
    return {
      points: points.flat(),
      dir: signedArea(points) > 0 ? 1 : -1,
      startAngle: Math.atan2(
        points[0][1] - centroid[1],
        points[0][0] - centroid[0],
      ),
    };
  });
}

/** The resting blob for each facet, for the given flow and screen size. */
export function blobTargets(
  flow: LaunchFlow,
  screenWidth: number,
  screenHeight: number,
): BlobTarget[] {
  return BLOB_TARGETS[flow].map(([fx, fy, fr], i) => ({
    cx: fx * screenWidth,
    cy: fy * screenHeight,
    radius: fr * screenWidth,
    seed: i * 1.37 + 0.4,
  }));
}

/**
 * Draws facet → blob at morph amount `morph` (0 = the logo facet, 1 = the
 * blob). The blob is a circle wobbled by slow sines; `live` (0–1) turns on
 * the breathing and drift, and `timeMs` keeps it moving after the intro.
 */
export function buildMorphPath(
  builder: SkPathBuilder,
  facet: FacetShape,
  target: BlobTarget,
  timeMs: number,
  live: number,
  morph: number,
) {
  "worklet";
  const { cx, cy, radius, seed } = target;
  const dx = live * 9 * Math.sin(timeMs * 0.00031 + seed);
  const dy = live * 7 * Math.cos(timeMs * 0.00027 + seed * 1.3);
  const pts = facet.points;
  for (let j = 0; j < MORPH_POINTS; j++) {
    let x = pts[2 * j];
    let y = pts[2 * j + 1];
    if (morph > 0) {
      const a =
        facet.startAngle + facet.dir * ((2 * Math.PI * j) / MORPH_POINTS);
      const wobble =
        0.09 * Math.sin(2 * a + seed) +
        0.06 * Math.sin(3 * a + seed * 1.7) +
        live *
          (0.05 * Math.sin(2 * a + timeMs * 0.0006 + seed) +
            0.04 * Math.sin(4 * a - timeMs * 0.0005 + seed * 0.6));
      const r = radius * (1 + wobble);
      x += (cx + dx + r * Math.cos(a) - x) * morph;
      y += (cy + dy + r * Math.sin(a) - y) * morph;
    }
    if (j === 0) builder.moveTo(x, y);
    else builder.lineTo(x, y);
  }
  builder.close();
}

export function clamp01(v: number) {
  "worklet";
  return Math.min(1, Math.max(0, v));
}

/** Progress (0–1) of a step that starts at `start` and lasts `duration` ms. */
export function progress(timeMs: number, start: number, duration: number) {
  "worklet";
  return clamp01((timeMs - start) / duration);
}

export function easeInOutCubic(t: number) {
  "worklet";
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInOutQuint(t: number) {
  "worklet";
  return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

export function easeOutCubic(t: number) {
  "worklet";
  return 1 - Math.pow(1 - t, 3);
}

export function easeOutQuint(t: number) {
  "worklet";
  return 1 - Math.pow(1 - t, 5);
}

export function easeOutBack(t: number, overshoot: number) {
  "worklet";
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2);
}
