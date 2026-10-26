// Shape maths for the Bloom splash: turn each logo facet into a soft blob.
// Pure functions, no React or rendering library. The ones used per frame are
// marked as worklets so they can run on the UI thread with Reanimated.
// Ported 1:1 from reference/bloom-splash.html.

import { MARK_EYE, MARK_FACETS, MARK_VIEWBOX } from "./chameleon-mark";
import { BLOB_TARGETS, MARK_SIZE, MORPH_POINTS, type LaunchFlow } from "./bloom-config";

export type Point = [number, number];

export type FacetShape = {
  /** MORPH_POINTS points, evenly spaced along the outline, in screen px. */
  points: Point[];
  centroid: Point;
  /** Winding direction, so the blob is drawn the same way round. */
  dir: 1 | -1;
  /** Angle of point 0 from the centroid, so point 0 of the blob lines up with it. */
  startAngle: number;
};

export type BlobTarget = { cx: number; cy: number; radius: number; seed: number };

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

/** Where the splash mark sits: centred in the screen, MARK_SIZE wide. */
export function splashMarkFrame(screenWidth: number, screenHeight: number) {
  const scale = MARK_SIZE / MARK_VIEWBOX;
  const left = (screenWidth - MARK_SIZE) / 2;
  const top = (screenHeight - MARK_SIZE) / 2;
  return {
    left,
    top,
    scale,
    eye: { x: left + MARK_EYE.x * scale, y: top + MARK_EYE.y * scale },
  };
}

/** The six facets in screen px, ready to morph. Compute once per screen size. */
export function prepareFacets(screenWidth: number, screenHeight: number): FacetShape[] {
  const { left, top, scale } = splashMarkFrame(screenWidth, screenHeight);
  return MARK_FACETS.map((d) => {
    const points = resample(
      parsePolygon(d).map(([x, y]): Point => [left + x * scale, top + y * scale]),
      MORPH_POINTS,
    );
    const centroid = points.reduce<Point>(
      (c, p) => [c[0] + p[0] / points.length, c[1] + p[1] / points.length],
      [0, 0],
    );
    return {
      points,
      centroid,
      dir: signedArea(points) > 0 ? 1 : -1,
      startAngle: Math.atan2(points[0][1] - centroid[1], points[0][0] - centroid[0]),
    };
  });
}

/** The resting blob for each facet, for the given flow and screen size. */
export function blobTargets(flow: LaunchFlow, screenWidth: number, screenHeight: number): BlobTarget[] {
  return BLOB_TARGETS[flow].map(([fx, fy, fr], i) => ({
    cx: fx * screenWidth,
    cy: fy * screenHeight,
    radius: fr * screenWidth,
    seed: i * 1.37 + 0.4,
  }));
}

/**
 * Outline of an organic blob. `live` (0–1) turns on the slow breathing and
 * drift; pass the facet's bloom progress so the motion fades in as it forms.
 * `timeMs` keeps advancing after the intro so the background stays alive.
 */
export function blobPoints(target: BlobTarget, facet: FacetShape, timeMs: number, live: number): Point[] {
  "worklet";
  const { cx, cy, radius, seed } = target;
  const dx = live * 9 * Math.sin(timeMs * 0.00031 + seed);
  const dy = live * 7 * Math.cos(timeMs * 0.00027 + seed * 1.3);
  const out: Point[] = [];
  for (let j = 0; j < MORPH_POINTS; j++) {
    const a = facet.startAngle + facet.dir * ((2 * Math.PI * j) / MORPH_POINTS);
    const wobble =
      0.09 * Math.sin(2 * a + seed) +
      0.06 * Math.sin(3 * a + seed * 1.7) +
      live * (0.05 * Math.sin(2 * a + timeMs * 0.0006 + seed) + 0.04 * Math.sin(4 * a - timeMs * 0.0005 + seed * 0.6));
    const r = radius * (1 + wobble);
    out.push([cx + dx + r * Math.cos(a), cy + dy + r * Math.sin(a)]);
  }
  return out;
}

export function lerpPoints(a: Point[], b: Point[], t: number): Point[] {
  "worklet";
  const out: Point[] = [];
  for (let i = 0; i < a.length; i++) {
    out.push([a[i][0] + (b[i][0] - a[i][0]) * t, a[i][1] + (b[i][1] - a[i][1]) * t]);
  }
  return out;
}

/** SVG path string; also accepted by Skia's Skia.Path.MakeFromSVGString. */
export function toSvgPath(points: Point[]): string {
  "worklet";
  let d = "";
  for (let i = 0; i < points.length; i++) {
    d += (i === 0 ? "M" : "L") + points[i][0].toFixed(1) + " " + points[i][1].toFixed(1);
  }
  return d + "Z";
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

export const ease = {
  inOutCubic(t: number) {
    "worklet";
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  },
  inOutQuint(t: number) {
    "worklet";
    return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2;
  },
  outCubic(t: number) {
    "worklet";
    return 1 - Math.pow(1 - t, 3);
  },
  outQuint(t: number) {
    "worklet";
    return 1 - Math.pow(1 - t, 5);
  },
  outBack(t: number, overshoot = 1.4) {
    "worklet";
    const c3 = overshoot + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2);
  },
};

/**
 * Look of facet `i` at bloom progress `p` (0 = logo facet, 1 = soft blob).
 * Returns the colour mix amount, opacity and blur radius to apply.
 */
export function bloomStyle(p: number, finalOpacity: number, finalBlur: number) {
  "worklet";
  const c = ease.outCubic(p);
  return {
    colorMix: c,
    opacity: 1 + (finalOpacity - 1) * c,
    blur: finalBlur * Math.pow(c, 1.3),
  };
}
